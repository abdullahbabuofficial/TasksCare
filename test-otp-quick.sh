#!/bin/bash

# Quick OTP test - Interactive
echo "🧪 TaskCare OTP Quick Test"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Read email
echo "📧 Enter your email address to receive test OTP:"
read -r EMAIL

if [ -z "$EMAIL" ]; then
  echo "❌ Email is required"
  exit 1
fi

echo ""
echo "📤 Sending OTP to $EMAIL..."
echo ""

# Send OTP
RESPONSE=$(curl -s -X POST "https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/auth/send-otp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0" \
  -d "{\"email\":\"$EMAIL\",\"purpose\":\"verification\"}")

echo "Response: $RESPONSE"
echo ""

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo "✅ OTP sent successfully!"
  echo "📬 Check your email inbox (and spam folder)"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "🔢 Enter the 6-digit code from your email:"
  read -r OTP

  echo ""
  echo "🔍 Verifying code..."

  VERIFY_RESPONSE=$(curl -s -X POST "https://zrkulovinrubcegrnxwv.supabase.co/functions/v1/make-server-83992acc/auth/verify-otp" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0" \
    -d "{\"email\":\"$EMAIL\",\"otp\":\"$OTP\",\"purpose\":\"verification\"}")

  echo "Response: $VERIFY_RESPONSE"
  echo ""

  if echo "$VERIFY_RESPONSE" | grep -q '"success":true'; then
    echo "✅ ✅ ✅ OTP VERIFIED! Integration working perfectly! ✅ ✅ ✅"
  else
    echo "❌ Verification failed. Check the code and try again."
  fi
else
  echo "❌ Failed to send OTP"
  echo "Error: $RESPONSE"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
