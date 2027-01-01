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

Chess rules: 5 minutes each by default, draws refund, pawns promote to queen. StakesMate game commissions are described separately below.

## Before real money
- Get a gaming/betting licence where you operate and Paystack's written approval for this business.
- Verify age and identity (the 18+ tick box is not enough).
- Replace db.json with a real database with transactions; add rate limiting, HTTPS, session expiry.
- Add engine-cheating detection and a dispute process.
- Withdrawals use Paystack Transfers: Registered business, funded balance, transfer OTP off. Check any 'pending' ones in your dashboard.


## Bot sandbox (offline testing)
Open `/sandbox.html` to play the non-chess games against configurable bot personalities or run bot-vs-bot batches (25–500 games). The sandbox runs in the browser and does not create server matches, touch player accounts, debit balances, or award stakes. Existing chess practice remains available at `/practice.html`.


## Tournaments
- Signed-in players can create public or private tournament listings from the Tournaments tab.
- Public listings appear in the Tournaments directory; private listings are opened with a unique invitation link.
- Creators can set the game (Chess, Whot, 4 in a Row, Checkers or Tic Tac Toe), start date/time, participant cap, advertised registration amount and advertised prize. Tournament matches use the selected game engine; chess alone has an optional clock.
- Chess tournaments support 1, 3, 5 or 10 minute clocks. Other games do not expose or run a game clock.
- Participants can register until the scheduled start time or until the tournament is full.
- Full entry fees are debited from player wallets at registration and are not charged a tournament commission. Creator-funded prizes are reserved at creation; registration-funded prizes accumulate from the full registration pool.
- At the scheduled start, the server automatically cancels a registration-funded tournament if the full registration pool is below the advertised prize, or if fewer than two players registered. All registration fees are refunded in full.
- A single-elimination knockout bracket is generated automatically, including byes. Matches are scheduled in 20-minute slots, marked ready automatically, and emailed to their players. Players launch a ready match from the Tournaments tab; the existing game engine runs it without an additional stake.
- Match results from live tournament games advance the bracket automatically. The final winner is credited the advertised prize, and any remaining registration pool goes to the creator. StakesMate retains 10% of registration fees.
- Tournament participants and creators receive email reminders at 24 hours, 1 hour and 10 minutes before the tournament start, where those reminder windows are reached. Each scheduled match also sends 10-minute and 1-minute reminders, followed by a match-ready email. This requires a valid Resend API key and a verified sender domain.

### Tournament funding and wallet accounting

Tournament creators choose one of two prize-funding methods:

- **Creator-funded:** the advertised prize is reserved from the creator's wallet at creation. Registration fees are paid in full to the creator. On settlement, StakesMate takes 10% of the advertised prize and the winner receives 90%.
- **Registration-funded:** each registration fee is deducted from the player's wallet in full and no commission is taken from it. The advertised prize is considered funded once the full registration pool covers it. On settlement, StakesMate takes 10% of the advertised prize, the winner receives 90%, and the creator receives any registration money left after the advertised prize is reserved.

Live tournament game results automatically advance the bracket and settle the final. Admins can cancel a tournament using `POST /api/admin/tournaments/cancel` with `{ "id": "tournament-id" }`, authenticated with the existing `x-admin` header; registration fees and any creator-funded prize reserve are refunded. Admin match-result fallback is available at `POST /api/admin/tournaments/match-result` with `{ "id": "tournament-id", "matchId": "match-id", "winner": "registered-player@email" }`. Tournament wallet debits and credits are included in balance reconciliation, and reserved tournament funds are included in the admin owed balance.

**Operational notes:** automatic email delivery requires `RESEND_API_KEY` and a verified `EMAIL_FROM` sender in Resend. The match-result fallback endpoint is admin-protected; normal results are recorded directly by the game engine. Tournament matchmaking and payment workflows should be tested in a staging environment before enabling real-money tournaments.

## Responsive game-screen update
- The Whot, Checkers, 4 in a Row and Tic Tac Toe practice screens now scale their complete game artwork and interactive overlays to the available viewport.
- Mobile instructions wrap cleanly; the forced landscape/sideways-phone instruction has been removed.
- Practice-mode headings replace the baked-in tournament headings on those screens.
- The live match layout and chess canvas now have additional narrow-screen sizing rules.
- Game rules and move logic were left unchanged.
