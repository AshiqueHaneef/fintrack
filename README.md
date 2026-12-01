# Fintrack

Personal finance tracker: monthly expenses, salary, EMIs, borrowed money, savings goals and reports.
Mobile-first, works on desktop, installable as a PWA. React + Vite + Tailwind, with Firebase Auth, Firestore and Hosting (free Spark plan).

## Features

- **Home**: balance left this month, what you can spend per day, day-by-day spending, next EMI, goal progress
- **Entries**: expenses, credits and savings by month, with categories
- **Reports**: cash flow over 6 months, share of income, income by source, spending by category, CSV export
- **Debts**: EMI schedules with due and overdue tracking, plus a borrowed-money list with repayments
- **Savings**: goals with targets and deposits

## Run it yourself

1. Create a Firebase project. Enable **Authentication > Email/Password** and create a **Firestore** database.
2. Register a web app in the project and copy its config.
3. Set up and start:

   ```bash
   npm install
   cp .env.example .env    # then fill in the values
   npm run dev
   ```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm test` | Unit tests for the money and date logic |
| `npm run build` | Production build into `dist/` |
| `npm run deploy` | Test, build, then deploy hosting and Firestore rules (needs `firebase login` and `firebase use <project>`) |
| `npm run seed` | Reset the demo account named in `.env` to mock data |

## Data and privacy

Each user's data lives under `users/{uid}` in Firestore. `firestore.rules` allows a signed-in user to read and write only their own subtree.
