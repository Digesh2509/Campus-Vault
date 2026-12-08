# CampusVault

**CampusVault** is an anonymous, privacy-first peer-to-peer campus community and study-material exchange platform designed for introverted students. It pairs Discord-inspired channel workflows and Linear-grade obsidian aesthetics with client-side Web Crypto encryption, Gemini-powered GuardBot moderation, and browser-layer anti-screenshot protections.

## Core Capabilities

- **Privacy-First Onboarding**: Validates a 10-digit mobile number with an instant simulated OTP verification step (hashed locally for spam deterrence—never revealed to peers), generates a customizable anonymous Campus Handle (e.g., `QuietScholar_402`), and provides 8 minimalist geometric SVG avatars alongside an optional custom upload.
- **Encrypted Campus Channels & 1-on-1 DMs**: Pre-seeded with `#general-help`, `#1st-year-survival`, `#exam-notes`, `#lab-manuals`, and `#ask-a-senior`. Every outgoing message is encrypted in-browser using the **Web Crypto API (`ECDH P-256` + `AES-256-GCM`)**, with a live Key Fingerprint Verification modal and per-message ciphertext inspection.
- **GuardBot AI Auto-Moderation & 3-Strike Auto-Ban**: Combines an instant deterministic local profanity/harassment/PII filter (`src/utils/moderation.ts`) with server-side **Gemini semantic toxicity screening** (`POST /api/moderate` via `@google/genai`). Blocked messages issue a system warning and increment strikes; reaching 3/3 strikes automatically suspends posting privileges.
- **Web-Layer Anti-Screenshot & Privacy Shield**: Blocks right-click context menus, text selection, and media dragging on sensitive surfaces; intercepts `PrintScreen`, `Ctrl+Shift+S`, `Cmd+Shift+3/4/5`, and window blur/tab switching to immediately blur the viewport; and overlays a dynamic diagonal viewer-handle + timestamp watermark across chat and material previews.
- **Senior Study Material Exchange**: Dedicated marketplace board for textbooks, handwritten notes, lab kits, and engineering drafters with campus pickup spots, availability windows, watermarked zoom inspection, listing creation, and one-click **"Message Senior Privately"** encrypted DMs.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Web Crypto API
- **Backend**: Express + Vite middleware (`server.ts`) hosting `/api/moderate` using `@google/genai`
- **Persistence**: Cleanly abstracted `VaultRepository` (`src/services/storageService.ts`) running out of the box on `localStorage` + IndexedDB mirror, designed for straightforward Firebase Firestore or Supabase integration.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```
   *(If `GEMINI_API_KEY` is omitted, GuardBot automatically continues enforcing its local regex/profanity/PII rules.)*

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Append `?autostart=1` to skip onboarding during local testing.

4. **Run unit tests & production build**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Repository Structure

```text
├── server.ts                         # Express + Vite dev/prod server & /api/moderate (Gemini)
├── src/
│   ├── App.tsx                       # Main 3-column workspace coordinator
│   ├── components/
│   │   ├── Avatars.tsx               # 8 geometric SVG avatars + optional upload fallback
│   │   ├── OnboardingScreen.tsx      # 10-digit mobile, simulated OTP, handle & avatar flow
│   │   ├── LeftSidebar.tsx           # Channels, Encrypted DMs, GuardBot standing
│   │   ├── ChatWorkspace.tsx         # E2EE live chat stream, GuardBot warnings, cipher inspector
│   │   ├── MaterialsBoard.tsx        # Senior study materials marketplace + creation modal
│   │   ├── RightPanel.tsx            # Active seniors directory & Material Details drawer
│   │   ├── PrivacyShield.tsx         # Anti-capture blur guard + dynamic handle watermark
│   │   ├── KeyVerificationModal.tsx  # ECDH/AES-GCM fingerprint & safety number verification
│   │   └── BanStatusScreen.tsx       # 3-strike suspension status & strike audit log
│   ├── services/
│   │   ├── storageService.ts         # VaultRepository abstraction (swap in Firebase/Supabase here)
│   │   └── moderationService.ts      # Local + server-side Gemini moderation coordinator
│   ├── utils/
│   │   ├── crypto.ts                 # Web Crypto ECDH P-256 + AES-256-GCM + SHA-256 fingerprints
│   │   ├── moderation.ts             # Deterministic moderation rules & strike state machine
│   │   ├── crypto.test.ts            # Unit tests for real Web Crypto encryption roundtrips
│   │   └── moderation.test.ts        # Unit tests for GuardBot filtering & 3-strike auto-ban
│   ├── data/seedData.ts              # Pre-seeded campus channels, seniors, and study materials
│   └── types/index.ts                # Core TypeScript domain models
```

## Swapping to Firebase / Supabase

All persistence calls route through `vaultStorage` implementing `VaultRepository` in `src/services/storageService.ts`. Replace its methods with Firestore (`onSnapshot` / `setDoc`) or Supabase (`supabase.from(...)`) to enable multi-device real-time sync while preserving client-side Web Crypto encryption and server-side `/api/moderate` enforcement.
