# Chess Stakes
1. npm install
2. cp .env.example .env  (add your Paystack TEST secret key)
3. npm start, then open http://localhost:3000 in two different browsers.
4. In Paystack > Settings > Webhooks set BASE_URL/paystack/webhook (needs a public https URL).

## Email codes (resend.com)
Create an API key and put it in .env. onboarding@resend.dev only emails your own Resend address;
verify your domain in Resend and set EMAIL_FROM to send to players.

## Google sign-in
In Google Cloud Console create an OAuth client ID (Web application). Add your site address
(and http://localhost and http://localhost:3000 for testing) to Authorised JavaScript origins,
then set GOOGLE_CLIENT_ID in .env.

Rules: 5 minutes each, commission is 10% of the whole pot, draws refund, pawns promote to queen.

## Before real money
- Get a gaming/betting licence where you operate and Paystack's written approval for this business.
- Verify age and identity (the 18+ tick box is not enough).
- Replace db.json with a real database with transactions; add rate limiting, HTTPS, session expiry.
- Add engine-cheating detection and a dispute process.
- Withdrawals use Paystack Transfers: Registered business, funded balance, transfer OTP off. Check any 'pending' ones in your dashboard.
