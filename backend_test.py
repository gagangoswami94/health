#!/usr/bin/env python3
"""
AI Wellness Companion Backend API Test Suite
Tests all backend endpoints with realistic data
"""

import requests
import json
import uuid
import base64
from datetime import datetime, timedelta
import sys

# Backend URL from frontend/.env
BASE_URL = "https://mindmate-78.preview.emergentagent.com/api"

class BackendTester:
    def __init__(self):
        self.session = requests.Session()
        self.test_user_id = None
        self.test_conversation_id = None
        self.results = {
            "passed": 0,
            "failed": 0,
            "errors": []
        }
    
    def log_result(self, test_name, success, message="", response=None):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name}")
        if message:
            print(f"   {message}")
        if response and not success:
            print(f"   Response: {response.status_code} - {response.text[:200]}")
        
        if success:
            self.results["passed"] += 1
        else:
            self.results["failed"] += 1
            self.results["errors"].append(f"{test_name}: {message}")
        print()
    
    def test_health_check(self):
        """Test API health endpoint"""
        try:
            response = self.session.get(f"{BASE_URL}/")
            if response.status_code == 200:
                data = response.json()
                if "AI Wellness Companion API" in data.get("message", ""):
                    self.log_result("Health Check", True, "API is healthy")
                    return True
                else:
                    self.log_result("Health Check", False, "Unexpected response format", response)
            else:
                self.log_result("Health Check", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Health Check", False, f"Connection error: {str(e)}")
        return False
    
    def test_user_management(self):
        """Test user CRUD operations"""
        # Test 1: Create User
        try:
            user_data = {
                "name": "Sarah Johnson",
                "notification_time": "07:30",
                "communication_preference": "balanced"
            }
            
            response = self.session.post(f"{BASE_URL}/users", json=user_data)
            if response.status_code == 200:
                user = response.json()
                self.test_user_id = user["id"]
                self.log_result("Create User", True, f"Created user: {user['name']} (ID: {user['id'][:8]}...)")
            else:
                self.log_result("Create User", False, f"HTTP {response.status_code}", response)
                return False
        except Exception as e:
            self.log_result("Create User", False, f"Error: {str(e)}")
            return False
        
        # Test 2: Get User
        try:
            response = self.session.get(f"{BASE_URL}/users/{self.test_user_id}")
            if response.status_code == 200:
                user = response.json()
                if user["name"] == "Sarah Johnson":
                    self.log_result("Get User", True, f"Retrieved user: {user['name']}")
                else:
                    self.log_result("Get User", False, "User data mismatch", response)
            else:
                self.log_result("Get User", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Get User", False, f"Error: {str(e)}")
        
        # Test 3: Update User
        try:
            update_data = {
                "name": "Sarah M. Johnson",
                "communication_preference": "detailed"
            }
            
            response = self.session.put(f"{BASE_URL}/users/{self.test_user_id}", json=update_data)
            if response.status_code == 200:
                user = response.json()
                if user["name"] == "Sarah M. Johnson" and user["communication_preference"] == "detailed":
                    self.log_result("Update User", True, "User updated successfully")
                else:
                    self.log_result("Update User", False, "Update data mismatch", response)
            else:
                self.log_result("Update User", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Update User", False, f"Error: {str(e)}")
        
        return True
    
    def test_checkin_api(self):
        """Test check-in API endpoints"""
        if not self.test_user_id:
            self.log_result("Check-in API", False, "No test user available")
            return False
        
        # Test 1: Create Check-in
        try:
            checkin_data = {
                "user_id": self.test_user_id,
                "mood_score": 4,
                "sleep_quality": 3,
                "energy_level": 4,
                "anxiety_level": 2,
                "notes": "Had a good morning meditation session. Feeling more centered today despite some work stress."
            }
            
            response = self.session.post(f"{BASE_URL}/checkins", json=checkin_data)
            if response.status_code == 200:
                checkin = response.json()
                if checkin["mood_score"] == 4 and checkin["sentiment"]:
                    self.log_result("Create Check-in", True, f"Check-in created with sentiment: {checkin['sentiment']}")
                else:
                    self.log_result("Create Check-in", False, "Check-in data incomplete", response)
            else:
                self.log_result("Create Check-in", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Create Check-in", False, f"Error: {str(e)}")
        
        # Test 2: Get Check-ins
        try:
            response = self.session.get(f"{BASE_URL}/checkins/{self.test_user_id}")
            if response.status_code == 200:
                checkins = response.json()
                if isinstance(checkins, list) and len(checkins) > 0:
                    self.log_result("Get Check-ins", True, f"Retrieved {len(checkins)} check-ins")
                else:
                    self.log_result("Get Check-ins", False, "No check-ins returned", response)
            else:
                self.log_result("Get Check-ins", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Get Check-ins", False, f"Error: {str(e)}")
        
        # Test 3: Get Latest Check-in
        try:
            response = self.session.get(f"{BASE_URL}/checkins/{self.test_user_id}/latest")
            if response.status_code == 200:
                checkin = response.json()
                if checkin and checkin.get("mood_score"):
                    self.log_result("Get Latest Check-in", True, f"Latest check-in mood: {checkin['mood_score']}/5")
                else:
                    self.log_result("Get Latest Check-in", False, "No latest check-in data", response)
            else:
                self.log_result("Get Latest Check-in", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Get Latest Check-in", False, f"Error: {str(e)}")
    
    def test_ai_chat(self):
        """Test AI Chat API with Claude Sonnet 4.5"""
        if not self.test_user_id:
            self.log_result("AI Chat API", False, "No test user available")
            return False
        
        try:
            chat_data = {
                "user_id": self.test_user_id,
                "message": "I'm feeling a bit overwhelmed with work today. I have three big deadlines coming up and I'm not sure how to prioritize.",
                "input_type": "text"
            }
            
            response = self.session.post(f"{BASE_URL}/chat", json=chat_data)
            if response.status_code == 200:
                chat_response = response.json()
                ai_message = chat_response.get("response", "")
                sentiment = chat_response.get("sentiment", {})
                
                if ai_message and len(ai_message) > 50:
                    # Check if response seems empathetic (contains supportive language)
                    empathetic_words = ["understand", "feel", "support", "help", "prioritize", "overwhelm", "stress"]
                    has_empathy = any(word in ai_message.lower() for word in empathetic_words)
                    
                    if has_empathy:
                        self.log_result("AI Chat - Empathetic Response", True, f"AI responded empathetically ({len(ai_message)} chars)")
                        self.test_conversation_id = chat_response.get("conversation_id")
                    else:
                        self.log_result("AI Chat - Empathetic Response", False, "Response lacks empathy")
                    
                    # Check sentiment analysis
                    if sentiment and "sentiment" in sentiment:
                        self.log_result("AI Chat - Sentiment Analysis", True, f"Detected sentiment: {sentiment['sentiment']}")
                    else:
                        self.log_result("AI Chat - Sentiment Analysis", False, "No sentiment analysis")
                else:
                    self.log_result("AI Chat API", False, "Response too short or empty", response)
            else:
                self.log_result("AI Chat API", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("AI Chat API", False, f"Error: {str(e)}")
    
    def test_patterns_api(self):
        """Test pattern analysis API"""
        if not self.test_user_id:
            self.log_result("Patterns API", False, "No test user available")
            return False
        
        try:
            response = self.session.get(f"{BASE_URL}/patterns/{self.test_user_id}?days=7")
            if response.status_code == 200:
                patterns = response.json()
                required_keys = ["daily_data", "averages", "trends", "insights"]
                
                if all(key in patterns for key in required_keys):
                    averages = patterns.get("averages", {})
                    insights = patterns.get("insights", [])
                    
                    self.log_result("Patterns API - Structure", True, "All required fields present")
                    
                    if averages and "mood" in averages:
                        self.log_result("Patterns API - Averages", True, f"Mood average: {averages['mood']}")
                    else:
                        self.log_result("Patterns API - Averages", False, "Missing averages data")
                    
                    if isinstance(insights, list):
                        self.log_result("Patterns API - Insights", True, f"Generated {len(insights)} insights")
                    else:
                        self.log_result("Patterns API - Insights", False, "Invalid insights format")
                else:
                    self.log_result("Patterns API", False, "Missing required fields", response)
            else:
                self.log_result("Patterns API", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Patterns API", False, f"Error: {str(e)}")
    
    def test_crisis_resources(self):
        """Test crisis resources API"""
        try:
            response = self.session.get(f"{BASE_URL}/crisis-resources")
            if response.status_code == 200:
                resources = response.json()
                
                if "resources" in resources and "disclaimer" in resources:
                    resource_list = resources["resources"]
                    if isinstance(resource_list, list) and len(resource_list) > 0:
                        # Check for key resources
                        has_suicide_prevention = any("988" in str(r) for r in resource_list)
                        has_crisis_text = any("741741" in str(r) for r in resource_list)
                        
                        if has_suicide_prevention and has_crisis_text:
                            self.log_result("Crisis Resources", True, f"Found {len(resource_list)} resources including key hotlines")
                        else:
                            self.log_result("Crisis Resources", False, "Missing key crisis resources")
                    else:
                        self.log_result("Crisis Resources", False, "No resources in response")
                else:
                    self.log_result("Crisis Resources", False, "Missing required fields", response)
            else:
                self.log_result("Crisis Resources", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Crisis Resources", False, f"Error: {str(e)}")
    
    def test_conversation_history(self):
        """Test conversation history endpoints"""
        if not self.test_user_id:
            self.log_result("Conversation History", False, "No test user available")
            return False
        
        # Test 1: Get conversations list
        try:
            response = self.session.get(f"{BASE_URL}/conversations/{self.test_user_id}")
            if response.status_code == 200:
                conversations = response.json()
                if isinstance(conversations, list):
                    self.log_result("Get Conversations List", True, f"Found {len(conversations)} conversations")
                else:
                    self.log_result("Get Conversations List", False, "Invalid response format")
            else:
                self.log_result("Get Conversations List", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Get Conversations List", False, f"Error: {str(e)}")
        
        # Test 2: Get specific conversation (if we have one)
        if self.test_conversation_id:
            try:
                response = self.session.get(f"{BASE_URL}/conversations/{self.test_user_id}/{self.test_conversation_id}")
                if response.status_code == 200:
                    conversation = response.json()
                    if "messages" in conversation:
                        messages = conversation["messages"]
                        self.log_result("Get Specific Conversation", True, f"Conversation has {len(messages)} messages")
                    else:
                        self.log_result("Get Specific Conversation", False, "No messages in conversation")
                else:
                    self.log_result("Get Specific Conversation", False, f"HTTP {response.status_code}", response)
            except Exception as e:
                self.log_result("Get Specific Conversation", False, f"Error: {str(e)}")
    
    def test_voice_transcription(self):
        """Test voice transcription API (limited test without actual audio)"""
        try:
            # Create a minimal base64 encoded "audio" (just for API structure test)
            fake_audio = base64.b64encode(b"fake_audio_data").decode()
            
            transcribe_data = {
                "audio_base64": fake_audio
            }
            
            response = self.session.post(f"{BASE_URL}/transcribe", json=transcribe_data)
            
            # We expect this to fail gracefully since it's not real audio
            if response.status_code == 200:
                result = response.json()
                if "success" in result:
                    if result["success"]:
                        self.log_result("Voice Transcription API", True, "API accepts requests (with fake audio)")
                    else:
                        self.log_result("Voice Transcription API", True, "API handles invalid audio gracefully")
                else:
                    self.log_result("Voice Transcription API", False, "Invalid response format")
            else:
                self.log_result("Voice Transcription API", False, f"HTTP {response.status_code}", response)
        except Exception as e:
            self.log_result("Voice Transcription API", False, f"Error: {str(e)}")
    
    def run_all_tests(self):
        """Run all backend tests"""
        print("🧪 AI Wellness Companion Backend API Tests")
        print("=" * 50)
        print(f"Testing against: {BASE_URL}")
        print()
        
        # Run tests in order of priority
        if not self.test_health_check():
            print("❌ Health check failed - stopping tests")
            return self.results
        
        self.test_user_management()
        self.test_checkin_api()
        self.test_ai_chat()
        self.test_patterns_api()
        self.test_crisis_resources()
        self.test_conversation_history()
        self.test_voice_transcription()
        
        # Print summary
        print("=" * 50)
        print(f"📊 Test Results: {self.results['passed']} passed, {self.results['failed']} failed")
        
        if self.results['errors']:
            print("\n❌ Failed Tests:")
            for error in self.results['errors']:
                print(f"   • {error}")
        
        return self.results

if __name__ == "__main__":
    tester = BackendTester()
    results = tester.run_all_tests()
    
    # Exit with error code if tests failed
    if results['failed'] > 0:
        sys.exit(1)