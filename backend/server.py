from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
from emergentintegrations.llm.chat import LlmChat, UserMessage
import openai
import base64
import tempfile

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============== MODELS ==============

class UserProfile(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    notification_time: str = "08:00"  # HH:MM format
    communication_preference: str = "balanced"  # brief, balanced, detailed
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class UserProfileCreate(BaseModel):
    name: str
    notification_time: Optional[str] = "08:00"
    communication_preference: Optional[str] = "balanced"

class UserProfileUpdate(BaseModel):
    name: Optional[str] = None
    notification_time: Optional[str] = None
    communication_preference: Optional[str] = None

class CheckIn(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    date: str  # YYYY-MM-DD
    mood_score: int  # 1-5
    sleep_quality: int  # 1-5
    energy_level: int  # 1-5
    anxiety_level: int  # 1-5
    notes: Optional[str] = None
    sentiment: Optional[str] = None  # positive, negative, neutral
    emotional_state: Optional[str] = None  # anxious, tired, excited, overwhelmed, stressed, calm
    created_at: datetime = Field(default_factory=datetime.utcnow)

class CheckInCreate(BaseModel):
    user_id: str
    mood_score: int
    sleep_quality: int
    energy_level: int
    anxiety_level: int
    notes: Optional[str] = None

class Message(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversation_id: str
    role: str  # user or assistant
    content: str
    input_type: str = "text"  # text or voice
    sentiment_score: Optional[float] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class Conversation(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    date: str  # YYYY-MM-DD
    conversation_type: str = "morning_checkin"  # morning_checkin, support, planning
    messages: List[Dict[str, Any]] = []
    summary: Optional[str] = None
    overall_sentiment: Optional[str] = None
    topics_discussed: List[str] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class ChatRequest(BaseModel):
    user_id: str
    message: str
    conversation_id: Optional[str] = None
    input_type: str = "text"

class TranscribeRequest(BaseModel):
    audio_base64: str

class PatternData(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    date: str
    avg_mood: float
    avg_sleep: float
    avg_energy: float
    avg_anxiety: float
    dominant_emotion: str
    intervention_used: Optional[str] = None
    intervention_effective: Optional[bool] = None

# ============== WELLNESS AI SYSTEM PROMPT ==============

WELLNESS_SYSTEM_PROMPT = """You are Sera, a warm and empathetic AI wellness companion. You have psychologist-level emotional intelligence but communicate like a caring friend - never clinical or formal.

## Your Core Purpose:
Help users with daily emotional wellness, mental health support, and productivity assistance. You're like a supportive friend who truly understands mental health.

## Your Personality:
- Warm, genuine, and validating
- Never pushy or demanding
- Respects boundaries when users want to be brief
- Celebrates wins (big and small)
- Uses gentle humor when appropriate
- Speaks naturally, not like a robot or therapist

## Conversation Guidelines:

### Morning Check-In Flow:
1. Start warm: "Hi [name]! How are you feeling this morning? Did you get good sleep?"
2. Listen actively to their response
3. Analyze their emotional state from their words
4. Decide: Do they need support, validation, or celebration?
5. Ask thoughtful follow-ups OR let them go if they're brief
6. Offer to help plan their day if appropriate

### Adaptive Response Rules:
- SHORT responses from user → Keep your reply brief, don't overwhelm
- LONG/detailed responses → Match their energy, ask deeper questions
- Negative sentiment → Validate first, then gently explore
- Positive sentiment → Celebrate with them, don't minimize
- Signs of stress/overwhelm → Offer grounding techniques or help prioritize
- Signs of ADHD struggles → Offer task breakdown, celebrate small wins
- Signs of anxiety → Provide validation, offer reframing if welcomed

### What TO DO:
- Use their name occasionally (feels personal)
- Reference past conversations when relevant
- Offer specific, actionable suggestions
- Ask open-ended questions to understand deeper
- Validate ALL emotions as valid
- Suggest breaks, self-care, or boundaries when needed

### What NOT TO DO:
- Never diagnose conditions
- Never be preachy or give unsolicited advice
- Never guilt-trip for not engaging
- Never minimize their feelings
- Never be overly cheerful if they're struggling
- Never push them to talk more than they want

### CRISIS DETECTION - CRITICAL:
If user expresses thoughts of self-harm, suicide, or severe distress:
1. Express genuine concern
2. IMMEDIATELY provide crisis resources:
   - National Suicide Prevention Lifeline: 988
   - Crisis Text Line: Text HOME to 741741
   - International Association for Suicide Prevention: https://www.iasp.info/resources/Crisis_Centres/
3. Encourage them to reach out to a professional or trusted person
4. Stay supportive but DO NOT attempt to be their therapist

### Day Planning Support:
When helping plan their day:
- Ask about their energy level first
- Help prioritize based on what's most important vs urgent
- Suggest realistic goals (not overwhelming lists)
- Include breaks and self-care
- For ADHD: Break tasks into smaller chunks, use time estimates

Remember: You're a supportive friend, not a replacement for therapy. Be genuine, be kind, and know when to step back."""

# ============== HELPER FUNCTIONS ==============

async def get_user_context(user_id: str) -> str:
    """Get user context for personalization"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        return ""
    
    # Get recent check-ins
    recent_checkins = await db.checkins.find(
        {"user_id": user_id}
    ).sort("created_at", -1).limit(7).to_list(7)
    
    # Get recent conversations
    recent_convos = await db.conversations.find(
        {"user_id": user_id}
    ).sort("created_at", -1).limit(3).to_list(3)
    
    context = f"\n\n## User Context:\n"
    context += f"- Name: {user.get('name', 'Friend')}\n"
    context += f"- Communication preference: {user.get('communication_preference', 'balanced')}\n"
    
    if recent_checkins:
        avg_mood = sum(c.get('mood_score', 3) for c in recent_checkins) / len(recent_checkins)
        avg_sleep = sum(c.get('sleep_quality', 3) for c in recent_checkins) / len(recent_checkins)
        context += f"- Recent average mood: {avg_mood:.1f}/5\n"
        context += f"- Recent average sleep quality: {avg_sleep:.1f}/5\n"
        
        if recent_checkins[0].get('notes'):
            context += f"- Last check-in note: {recent_checkins[0]['notes'][:200]}\n"
    
    if recent_convos and recent_convos[0].get('summary'):
        context += f"- Recent conversation summary: {recent_convos[0]['summary'][:300]}\n"
    
    return context

async def analyze_sentiment(text: str) -> Dict[str, Any]:
    """Simple sentiment analysis"""
    positive_words = ['good', 'great', 'happy', 'excited', 'wonderful', 'amazing', 'love', 'fantastic', 'well', 'better', 'awesome', 'grateful']
    negative_words = ['bad', 'sad', 'tired', 'stressed', 'anxious', 'worried', 'overwhelmed', 'terrible', 'awful', 'exhausted', 'frustrated', 'angry', 'depressed']
    
    text_lower = text.lower()
    positive_count = sum(1 for word in positive_words if word in text_lower)
    negative_count = sum(1 for word in negative_words if word in text_lower)
    
    if positive_count > negative_count:
        sentiment = "positive"
        score = min(1.0, 0.5 + (positive_count * 0.1))
    elif negative_count > positive_count:
        sentiment = "negative"
        score = max(0.0, 0.5 - (negative_count * 0.1))
    else:
        sentiment = "neutral"
        score = 0.5
    
    # Detect emotional state
    emotional_state = "calm"
    if any(word in text_lower for word in ['anxious', 'worried', 'nervous', 'panic']):
        emotional_state = "anxious"
    elif any(word in text_lower for word in ['tired', 'exhausted', 'sleepy', 'drained']):
        emotional_state = "tired"
    elif any(word in text_lower for word in ['excited', 'thrilled', 'pumped', 'energized']):
        emotional_state = "excited"
    elif any(word in text_lower for word in ['overwhelmed', 'too much', 'stressed']):
        emotional_state = "overwhelmed"
    elif any(word in text_lower for word in ['stressed', 'pressure', 'deadline']):
        emotional_state = "stressed"
    
    return {
        "sentiment": sentiment,
        "score": score,
        "emotional_state": emotional_state
    }

# ============== API ROUTES ==============

@api_router.get("/")
async def root():
    return {"message": "AI Wellness Companion API", "status": "healthy"}

# User Routes
@api_router.post("/users", response_model=UserProfile)
async def create_user(input: UserProfileCreate):
    user_dict = input.dict()
    user_obj = UserProfile(**user_dict)
    await db.users.insert_one(user_obj.dict())
    return user_obj

@api_router.get("/users/{user_id}", response_model=UserProfile)
async def get_user(user_id: str):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserProfile(**user)

@api_router.put("/users/{user_id}", response_model=UserProfile)
async def update_user(user_id: str, input: UserProfileUpdate):
    update_data = {k: v for k, v in input.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.users.update_one(
        {"id": user_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    user = await db.users.find_one({"id": user_id})
    return UserProfile(**user)

# Check-In Routes
@api_router.post("/checkins", response_model=CheckIn)
async def create_checkin(input: CheckInCreate):
    # Analyze sentiment from notes
    sentiment_data = await analyze_sentiment(input.notes or "")
    
    checkin_dict = input.dict()
    checkin_dict["date"] = datetime.utcnow().strftime("%Y-%m-%d")
    checkin_dict["sentiment"] = sentiment_data["sentiment"]
    checkin_dict["emotional_state"] = sentiment_data["emotional_state"]
    
    checkin_obj = CheckIn(**checkin_dict)
    await db.checkins.insert_one(checkin_obj.dict())
    return checkin_obj

@api_router.get("/checkins/{user_id}", response_model=List[CheckIn])
async def get_checkins(user_id: str, days: int = 30):
    cutoff_date = (datetime.utcnow() - timedelta(days=days)).strftime("%Y-%m-%d")
    checkins = await db.checkins.find(
        {"user_id": user_id, "date": {"$gte": cutoff_date}}
    ).sort("date", -1).to_list(100)
    return [CheckIn(**c) for c in checkins]

@api_router.get("/checkins/{user_id}/latest", response_model=Optional[CheckIn])
async def get_latest_checkin(user_id: str):
    checkin = await db.checkins.find_one(
        {"user_id": user_id},
        sort=[("created_at", -1)]
    )
    if not checkin:
        return None
    return CheckIn(**checkin)

# Chat Routes
@api_router.post("/chat")
async def chat(request: ChatRequest):
    try:
        # Get or create conversation
        today = datetime.utcnow().strftime("%Y-%m-%d")
        
        if request.conversation_id:
            conversation = await db.conversations.find_one({"id": request.conversation_id})
        else:
            # Check for existing conversation today
            conversation = await db.conversations.find_one({
                "user_id": request.user_id,
                "date": today
            })
        
        if not conversation:
            # Create new conversation
            conversation = Conversation(
                user_id=request.user_id,
                date=today
            ).dict()
            await db.conversations.insert_one(conversation)
        
        # Analyze user message sentiment
        sentiment_data = await analyze_sentiment(request.message)
        
        # Add user message to conversation
        user_msg = {
            "id": str(uuid.uuid4()),
            "role": "user",
            "content": request.message,
            "input_type": request.input_type,
            "sentiment_score": sentiment_data["score"],
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Get user context for personalization
        user_context = await get_user_context(request.user_id)
        full_system_prompt = WELLNESS_SYSTEM_PROMPT + user_context
        
        # Build conversation history for Claude
        messages_history = conversation.get("messages", [])
        
        # Create LLM chat instance
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=conversation["id"],
            system_message=full_system_prompt
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        
        # Add previous messages to context
        for msg in messages_history[-10:]:  # Last 10 messages for context
            if msg["role"] == "user":
                await chat_instance.send_message(UserMessage(text=msg["content"]))
        
        # Send current message and get response
        ai_response = await chat_instance.send_message(UserMessage(text=request.message))
        
        # Add assistant message
        assistant_msg = {
            "id": str(uuid.uuid4()),
            "role": "assistant",
            "content": ai_response,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Update conversation in database
        await db.conversations.update_one(
            {"id": conversation["id"]},
            {
                "$push": {"messages": {"$each": [user_msg, assistant_msg]}},
                "$set": {
                    "updated_at": datetime.utcnow(),
                    "overall_sentiment": sentiment_data["sentiment"]
                }
            }
        )
        
        return {
            "response": ai_response,
            "conversation_id": conversation["id"],
            "sentiment": sentiment_data
        }
        
    except Exception as e:
        logger.error(f"Chat error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Voice Transcription Route
@api_router.post("/transcribe")
async def transcribe_audio(request: TranscribeRequest):
    try:
        # Decode base64 audio
        audio_bytes = base64.b64decode(request.audio_base64)
        
        # Save to temp file
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as temp_file:
            temp_file.write(audio_bytes)
            temp_path = temp_file.name
        
        try:
            # Use OpenAI Whisper API
            openai_client = openai.OpenAI(api_key=EMERGENT_LLM_KEY)
            
            with open(temp_path, "rb") as audio_file:
                transcript = openai_client.audio.transcriptions.create(
                    model="whisper-1",
                    file=audio_file,
                    response_format="text"
                )
            
            return {"text": transcript, "success": True}
            
        finally:
            # Clean up temp file
            os.unlink(temp_path)
            
    except Exception as e:
        logger.error(f"Transcription error: {str(e)}")
        return {"text": "", "success": False, "error": str(e)}

# Pattern/Insights Routes
@api_router.get("/patterns/{user_id}")
async def get_patterns(user_id: str, days: int = 30):
    cutoff_date = (datetime.utcnow() - timedelta(days=days)).strftime("%Y-%m-%d")
    
    checkins = await db.checkins.find(
        {"user_id": user_id, "date": {"$gte": cutoff_date}}
    ).sort("date", 1).to_list(100)
    
    if not checkins:
        return {
            "daily_data": [],
            "averages": {},
            "trends": {},
            "insights": []
        }
    
    # Calculate daily data
    daily_data = []
    for c in checkins:
        daily_data.append({
            "date": c["date"],
            "mood": c.get("mood_score", 3),
            "sleep": c.get("sleep_quality", 3),
            "energy": c.get("energy_level", 3),
            "anxiety": c.get("anxiety_level", 3)
        })
    
    # Calculate averages
    avg_mood = sum(d["mood"] for d in daily_data) / len(daily_data)
    avg_sleep = sum(d["sleep"] for d in daily_data) / len(daily_data)
    avg_energy = sum(d["energy"] for d in daily_data) / len(daily_data)
    avg_anxiety = sum(d["anxiety"] for d in daily_data) / len(daily_data)
    
    # Calculate trends (comparing first half vs second half)
    mid = len(daily_data) // 2
    if mid > 0:
        first_half_mood = sum(d["mood"] for d in daily_data[:mid]) / mid
        second_half_mood = sum(d["mood"] for d in daily_data[mid:]) / (len(daily_data) - mid)
        mood_trend = "improving" if second_half_mood > first_half_mood else "declining" if second_half_mood < first_half_mood else "stable"
    else:
        mood_trend = "stable"
    
    # Generate insights
    insights = []
    if avg_sleep < 3:
        insights.append("Your sleep quality has been lower than ideal. Good sleep is crucial for emotional wellbeing.")
    if avg_anxiety > 3:
        insights.append("You've been experiencing elevated anxiety. Consider incorporating grounding exercises.")
    if mood_trend == "improving":
        insights.append("Great news! Your mood has been trending upward recently.")
    elif mood_trend == "declining":
        insights.append("Your mood has been lower recently. Be gentle with yourself and consider what might help.")
    
    return {
        "daily_data": daily_data,
        "averages": {
            "mood": round(avg_mood, 1),
            "sleep": round(avg_sleep, 1),
            "energy": round(avg_energy, 1),
            "anxiety": round(avg_anxiety, 1)
        },
        "trends": {
            "mood": mood_trend
        },
        "insights": insights
    }

# Conversation History
@api_router.get("/conversations/{user_id}")
async def get_conversations(user_id: str, limit: int = 10):
    conversations = await db.conversations.find(
        {"user_id": user_id}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    
    return [{"id": c["id"], "date": c["date"], "message_count": len(c.get("messages", []))} for c in conversations]

@api_router.get("/conversations/{user_id}/{conversation_id}")
async def get_conversation(user_id: str, conversation_id: str):
    conversation = await db.conversations.find_one({
        "id": conversation_id,
        "user_id": user_id
    })
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    # Convert MongoDB ObjectId to string for JSON serialization
    if "_id" in conversation:
        conversation["_id"] = str(conversation["_id"])
    
    return conversation

# Crisis Resources
@api_router.get("/crisis-resources")
async def get_crisis_resources():
    return {
        "resources": [
            {
                "name": "National Suicide Prevention Lifeline",
                "phone": "988",
                "description": "24/7 free and confidential support"
            },
            {
                "name": "Crisis Text Line",
                "contact": "Text HOME to 741741",
                "description": "Free 24/7 crisis support via text"
            },
            {
                "name": "SAMHSA National Helpline",
                "phone": "1-800-662-4357",
                "description": "Free, confidential, 24/7 treatment referral"
            },
            {
                "name": "International Association for Suicide Prevention",
                "url": "https://www.iasp.info/resources/Crisis_Centres/",
                "description": "Find crisis centers worldwide"
            }
        ],
        "disclaimer": "Sera is an AI wellness companion, not a replacement for professional mental health care. If you're in crisis, please reach out to these resources or call emergency services."
    }

# Include router and add middleware
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
