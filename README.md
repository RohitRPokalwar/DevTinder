<div align="center">

# MatchStack

**Find the developer you will ship with.**
A matching app where people swipe on each other's skills, connect, and chat in real time.

[![CI](https://github.com/RohitRPokalwar/DevTinder/actions/workflows/ci.yml/badge.svg)](https://github.com/RohitRPokalwar/DevTinder/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?logo=mongodb&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-010101?logo=socketdotio&logoColor=white)

**[Live demo](https://matchstack-hx15.onrender.com)** · [Test results](docs/TEST_RESULTS.md) · [Project documentation](PROJECT_DOCUMENTATION.md)

</div>

> The demo runs on a free server that sleeps when nobody uses it. The first visit can take up to a minute; the page shows a "Connecting to the server" message while it wakes up.

## What it is

MatchStack is for developers who want to find a teammate, a study partner or a co-founder. Every profile lists real skills. You see who shares your stack, swipe **Connect** or **Pass**, and when the other person accepts, you can chat.

## Screenshots

| | |
|---|---|
| ![Home page](docs/screenshots/home.png)<br>**Home** | ![Swipe feed](docs/screenshots/feed.png)<br>**Swipe feed**, ranked by shared skills |
| ![Real-time chat](docs/screenshots/chat.png)<br>**Real-time chat** | ![Connections](docs/screenshots/connections.png)<br>**Connections** |

On a phone:

<p>
  <img src="docs/screenshots/feed-mobile.png" alt="Swipe feed on a phone" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/chat-mobile.png" alt="Chat on a phone" width="260">
</p>

<sub>The screenshots use sample profiles and cartoon avatars, not real people.</sub>

## Features

| Area | What you get |
|---|---|
| Discovery | Swipe cards (drag, buttons or arrow keys), ranked by shared skills, with Undo for 10 minutes after a swipe |
| Ranking | 10 points for each shared skill and 5 for a Premium profile, ordered with a hand-written binary max-heap |
| Filters | Age filter for everyone, skills filter for Premium |
| Connections | Requests inbox, accept or reject, cancel a sent request, unmatch |
| People you may know | Second-degree suggestions found by walking the connection graph two levels |
| Chat | Real-time messages with Socket.io, online status, unread counters, per-user rate limits |
| Safety | Block, report, verified email before you can send requests |
| Accounts | Email sign-up with verification, password reset, GitHub sign-in |
| Premium | Unlimited connects (free accounts get 10 a day), skills filter, a payment flow with a signed webhook |
| Admin | Admin panel to review reports and switch email notifications on or off |
| Emails | Verification, reset, request and accepted notices, and a daily digest sent by a scheduled job |
| Interface | Light and dark themes, mobile and laptop layouts, loaders on every page |

## How it works

```
React (Vite, Redux Toolkit, Tailwind, DaisyUI)
        |  REST (/api)  +  Socket.io
        v
Express API  -->  routes  -->  models (Mongoose)  -->  MongoDB
        |
        +-- node-cron (daily digest) · Nodemailer (email) · JWT in an httpOnly cookie
```

Some parts are written by hand instead of using a library:

- **Binary max-heap** (`Backend/src/utils/PriorityQueue.js`): builds the feed ranking in O(n) and takes out only the people the page needs.
- **LRU cache** (`Backend/src/utils/LRUCache.js`): a hash map plus a doubly linked list, O(1) read and write. It caches public profiles.
- **Graph walk** (`/api/user/mutual-connections`): finds friends of friends with plain maps and sets.

Things that keep the data correct under many simultaneous requests:

- The daily swipe limit uses **atomic MongoDB updates**, so two fast clicks can not slip past it.
- A **unique index on a sorted pair key** means two people can only ever have one connection record, even if both send a request at the same moment.
- The payment webhook checks the signature first, then the amount, then flips the order status in one atomic update so a repeated webhook can not give Premium twice.

Security basics: bcrypt (12 rounds), JWT in an httpOnly cookie, Helmet headers, rate limiting on login and sign-up, input validation, a CORS allow-list, and hashed one-time tokens that expire after 15 minutes.

## Tech stack

- **Frontend:** React 19, Vite, Redux Toolkit, React Router, Tailwind CSS 4, DaisyUI 5, axios, socket.io-client
- **Backend:** Node.js 22, Express 4, Mongoose 8, Socket.io, JSON Web Tokens, bcrypt, Nodemailer, node-cron, Helmet, express-rate-limit
- **Database:** MongoDB
- **Testing and delivery:** Node's built-in test runner, GitHub Actions, Render

## Run it on your computer

You need Node.js 22 and a MongoDB database (Atlas free tier works).

```bash
git clone https://github.com/RohitRPokalwar/DevTinder.git
cd DevTinder
```

**1. Backend**

```bash
cd Backend
npm install
cp src/config/.env.example src/config/.env   # then fill in your values
npm run dev
```

The API listens on `http://localhost:7777`. The variables are explained in [`.env.example`](Backend/src/config/.env.example). Only `DB_CONNECTION_SECRET`, `JWT_SECRET` and `FRONTEND_URL` are needed to start; add the email settings to receive real emails.

**2. Frontend** (in a second terminal)

```bash
cd Frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The dev server forwards `/api` and `/socket.io` to the backend, so no extra setup is needed.

**3. Sample data (optional)**

```bash
cd Backend
npm run seed -- --yes      # adds 30 sample developer profiles (@example.com)
npm run create-admin       # creates an admin account
```

The seed script refuses to run in production and does nothing if sample users already exist.

## Tests

```bash
cd Backend  && npm test     # 57 tests: unit tests plus integration tests on a real MongoDB
cd Frontend && npm test     # 8 tests for the Redux store
cd Backend  && npm run bench
```

- The integration tests start the real routes and run them against a database named `matchstack_test`, filled with the 30 sample profiles. The database is dropped before and after each run, and the tests refuse to touch any other database. Set `MONGO_TEST_URI` to use your own MongoDB; without any MongoDB configured they are skipped.
- Examples of what is checked: the feed order against an independent calculation, the Premium-only skills filter, the 10-swipe limit with 25 simultaneous swipes, and exactly one record when two people connect at the same moment.
- GitHub Actions runs everything on each push and starts a fresh MongoDB for the integration tests.

Full results, including benchmark numbers: [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md).

## Deploy

The repository includes a Render Blueprint ([`render.yaml`](render.yaml)) that creates both services:

1. In Render choose **New, Blueprint** and select this repository.
2. Fill in the secret values when asked (names are listed in `render.yaml`).
3. When both services are live, set the backend address on the frontend (`VITE_API_URL`, `VITE_SOCKET_URL`) and the frontend address on the backend (`FRONTEND_URL`, `CORS_ORIGINS`). Set `COOKIE_SAMESITE=none`, because the two sites are on different domains.

## Project structure

```
Backend/
  src/
    app.js            server, middleware, route mounting
    routes/           auth, profile, requests, user (feed), chat, safety, payment, admin
    models/           User, ConnectionRequest, Message, Block, Report, Payment
    middlewares/      login check, admin check
    utils/            heap, LRU cache, swipe limit, email, chat socket, validation
    payment/          test gateway, webhook
  test/               unit and integration tests
  bench/              benchmark script
Frontend/
  src/components/     pages and UI pieces
  src/utils/          Redux slices, socket client
docs/                 test results
```

## Known limits

- **Email on free hosting:** some hosts, including Render's free plan, block the SMTP ports, so emails do not send there. Run the backend on a paid instance or send mail through an HTTPS email service.
- **Payments use a built-in test gateway.** It is switched off in production unless `ALLOW_MOCK_PAYMENTS=true`, because anyone could "pay" for free. A real provider would replace `Backend/src/payment/provider.js`.
- **Feed size:** the feed ranks candidates in memory, so it slows down as the number of users grows (about 46 ms with 31 users and 180 ms with 2,031 in the benchmark). Pagination at the database level is the next step.
- **Photos** are stored on the server's disk, which free hosts reset on every deploy.
- Chat and the payment webhook have no automated tests yet, and there are no browser end-to-end tests.

## More documentation

- [Project documentation](PROJECT_DOCUMENTATION.md): architecture, models and endpoints in detail
- [Data structures and algorithms guide](INTERVIEW_PREP_DSA.md)
- [Test results](docs/TEST_RESULTS.md)

## Author

Built by [Rohit Pokalwar](https://github.com/RohitRPokalwar).
