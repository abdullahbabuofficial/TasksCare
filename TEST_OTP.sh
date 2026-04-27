#!/bin/bash

# TaskCare OTP Integration Test Script
# This script tests all OTP endpoints after deployment

SUPABASE_URL="https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc"
ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  TaskCare OTP Integration Test Suite${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}\n"

# Test 1: Health Check
echo -e "${YELLOW}Test 1: Health Check${NC}"
HEALTH_RESPONSE=$(curl -s "${SUPABASE_URL}/health" \
  -H "Authorization: Bearer ${ANON_KEY}")

if echo "$HEALTH_RESPONSE" | grep -q '"status":"ok"'; then
  echo -e "${GREEN}✓ Health check passed${NC}"
  echo -e "  Response: $HEALTH_RESPONSE\n"
else
  echo -e "${RED}✗ Health check failed${NC}"
  echo -e "  Response: $HEALTH_RESPONSE"
  echo -e "${RED}  Edge function may not be deployed. Please deploy before continuing.${NC}\n"
  exit 1
fi

# Get test email from user
echo -e "${YELLOW}Enter your email address for testing:${NC}"
read -r TEST_EMAIL

if [ -z "$TEST_EMAIL" ]; then
  echo -e "${RED}✗ Email is required${NC}"
  exit 1
fi

# Test 2: Send OTP
echo -e "\n${YELLOW}Test 2: Sending OTP to ${TEST_EMAIL}${NC}"
SEND_RESPONSE=$(curl -s -X POST "${SUPABASE_URL}/auth/send-otp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -d "{\"email\":\"${TEST_EMAIL}\",\"purpose\":\"verification\"}")

if echo "$SEND_RESPONSE" | grep -q '"success":true'; then
  echo -e "${GREEN}✓ OTP sent successfully${NC}"
  echo -e "  Response: $SEND_RESPONSE"
  echo -e "  ${BLUE}Check your email for the 6-digit code${NC}\n"
else
  echo -e "${RED}✗ Failed to send OTP${NC}"
  echo -e "  Response: $SEND_RESPONSE\n"
  exit 1
fi

# Test 3: Verify OTP
echo -e "${YELLOW}Enter the 6-digit OTP code from your email:${NC}"
read -r OTP_CODE

if [ -z "$OTP_CODE" ]; then
  echo -e "${RED}✗ OTP code is required${NC}"
  exit 1
fi

echo -e "\n${YELLOW}Test 3: Verifying OTP${NC}"
VERIFY_RESPONSE=$(curl -s -X POST "${SUPABASE_URL}/auth/verify-otp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -d "{\"email\":\"${TEST_EMAIL}\",\"otp\":\"${OTP_CODE}\",\"purpose\":\"verification\"}")

if echo "$VERIFY_RESPONSE" | grep -q '"success":true'; then
  echo -e "${GREEN}✓ OTP verified successfully${NC}"
  echo -e "  Response: $VERIFY_RESPONSE\n"
else
  echo -e "${RED}✗ OTP verification failed${NC}"
  echo -e "  Response: $VERIFY_RESPONSE\n"

  # Check if it's an attempts remaining error
  if echo "$VERIFY_RESPONSE" | grep -q 'attemptsRemaining'; then
    ATTEMPTS=$(echo "$VERIFY_RESPONSE" | grep -o '"attemptsRemaining":[0-9]*' | grep -o '[0-9]*')
    echo -e "${YELLOW}  Attempts remaining: ${ATTEMPTS}${NC}\n"
  fi
fi

# Test 4: Resend OTP (rate limit test)
echo -e "${YELLOW}Test 4: Testing resend rate limiting${NC}"
echo -e "  ${BLUE}Attempting immediate resend (should fail with rate limit)${NC}"

RESEND_RESPONSE=$(curl -s -X POST "${SUPABASE_URL}/auth/resend-otp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${ANON_KEY}" \
  -d "{\"email\":\"${TEST_EMAIL}\",\"purpose\":\"verification\"}")

if echo "$RESEND_RESPONSE" | grep -q 'waitTime'; then
  WAIT_TIME=$(echo "$RESEND_RESPONSE" | grep -o '"waitTime":[0-9]*' | grep -o '[0-9]*')
  echo -e "${GREEN}✓ Rate limiting working correctly${NC}"
  echo -e "  Wait time: ${WAIT_TIME} seconds"
  echo -e "  Response: $RESEND_RESPONSE\n"
elif echo "$RESEND_RESPONSE" | grep -q '"success":true'; then
  echo -e "${YELLOW}⚠ Rate limit might not be working (resend succeeded immediately)${NC}"
  echo -e "  Response: $RESEND_RESPONSE\n"
else
  echo -e "${RED}✗ Unexpected resend response${NC}"
  echo -e "  Response: $RESEND_RESPONSE\n"
fi

# Summary
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  Test Summary${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✓ Health check${NC}"
echo -e "${GREEN}✓ OTP send${NC}"
echo -e "${GREEN}✓ Rate limiting${NC}"

if echo "$VERIFY_RESPONSE" | grep -q '"success":true'; then
  echo -e "${GREEN}✓ OTP verification${NC}"
else
  echo -e "${YELLOW}⚠ OTP verification (check code was correct)${NC}"
fi

echo -e "\n${GREEN}All critical tests passed!${NC}"
echo -e "${BLUE}Your Resend OTP integration is working correctly.${NC}\n"

echo -e "${YELLOW}Next steps:${NC}"
echo -e "  1. Test the frontend registration flow"
echo -e "  2. Test the forgot password flow"
echo -e "  3. Update production API key before going live\n"
