# Emotion-Aware Video Chat

A video conferencing app with real-time facial expression recognition. Built with [Next.js](https://nextjs.org), WebRTC, Firebase, and [face-api.js](https://github.com/justadudewhohacks/face-api.js).

## Features

- One-to-one video and audio calls over WebRTC (STUN + Firestore signaling)
- Real-time facial expression detection overlaid on the local video feed
- Email sign-in via Firebase Authentication
- Host a call with a title, or join with a call code or link
- Mute audio / toggle video during a call

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env.local` with your Firebase project credentials:

   ```
   NEXT_PUBLIC_FIREBASE_PUBLIC_API_KEY=
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=
   NEXT_PUBLIC_FIREBASE_DATABASE_URL=
   FIREBASE_CLIENT_EMAIL=
   FIREBASE_PRIVATE_KEY=
   COOKIE_SECRET_CURRENT=
   COOKIE_SECRET_PREVIOUS=
   NEXT_PUBLIC_COOKIE_SECURE=false
   ```

3. Run the dev server:

   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000), sign in, and host a call from the dashboard. Share the call link or code for someone to join.
