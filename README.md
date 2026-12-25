<div align="center">

<img src="assets/images/campusswap-logo.png" width="120" alt="CampusSwap Logo">

# CampusSwap

### Campus-Based Second-Hand Marketplace & Item Exchange

A mobile application developed for university students to buy,
sell and exchange second-hand items within their campus community.

![React Native](https://img.shields.io/badge/React_Native-20232A?style=flat&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=flat&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=flat&logo=firebase&logoColor=black)

</div>

---

## About the Project

CampusSwap is a mobile marketplace designed for students at
Afyon Kocatepe University.

Students can publish listings, discover products, submit purchase
requests and exchange items with other students.

The application supports university email verification,
real-time database updates and transaction tracking.

## Features

### Authentication
- University email domain restriction
- Email and password authentication
- Email verification using Firebase Authentication
- Custom SMTP configuration
- Password reset
- Persistent user sessions

### Marketplace
- Create, edit and delete listings
- Upload and preview product images
- Real-time listing updates
- Product search with autocomplete
- Category filtering
- Product condition selection
- Full-screen image preview

### Item Exchange
- Send and receive exchange offers
- Accept or reject offers
- Withdraw pending offers
- Reserve items during exchanges
- Dual-party delivery confirmation
- Exchange cancellation and history

### Purchase Management
- Submit purchase requests
- Accept or reject purchase requests
- Product reservation
- Delivery and payment confirmation
- Purchase cancellation and history

### User Profile
- Personal listing management
- Active, sold and exchanged item statistics
- Account management
- Email-based communication

## Technologies

| Technology | Purpose |
|---|---|
| React Native | Mobile application development |
| Expo | Development and testing environment |
| TypeScript | Type-safe application development |
| Expo Router | File-based navigation |
| Firebase Authentication | User authentication |
| Cloud Firestore | Real-time database |
| Expo Image Picker | Product image selection |
| AsyncStorage | Authentication persistence |
| Expo Vector Icons | User interface icons |

## Project Structure

```text
src/
├── app/
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── home.tsx
│   ├── create.tsx
│   ├── edit.tsx
│   ├── trade.tsx
│   ├── my-trades.tsx
│   ├── my-sales.tsx
│   └── profile.tsx
├── components/
│   ├── BottomNav.tsx
│   └── ContactButton.tsx
└── firebaseConfig.example.js
```

## Database Structure

CampusSwap uses three main Cloud Firestore collections.

| Collection | Description |
|---|---|
| listings | Product information and availability |
| tradeOffers | Exchange offers and delivery confirmations |
| saleRequests | Purchase requests and transaction status |

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/rumeysakaya2929/CampusSwap.git
cd CampusSwap
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure Firebase

- Create a Firebase project.
- Enable Email/Password Authentication.
- Create a Cloud Firestore database.
- Configure appropriate Firestore security rules.
- Copy firebaseConfig.example.js to firebaseConfig.js inside src.
- Replace the placeholder values with your Firebase configuration.
- Configure email delivery settings if required.

The application is currently configured for university email
addresses ending with @usr.aku.edu.tr.

### 4. Start the application

```bash
npx expo start
```

Scan the QR code using Expo Go on a compatible mobile device.

## Security

- University email verification
- Firestore security rules
- Listing ownership checks
- Transaction participant authorization
- Firestore transactions for consistent updates

Firebase security rules and SMTP credentials must be configured
separately and are not included in this repository.

## Transaction Process

CampusSwap supports in-person transactions within the campus.

Students can arrange a meeting through email after a request
has been accepted. Both parties confirm their respective
transaction steps in the application.

The application does not process online payments.

## Development Status

Developed as a university course project and tested on iOS
using Expo Go.

## Developer

**Rümeysa Kaya**

Computer Engineering  
Afyon Kocatepe University

[GitHub Profile](https://github.com/rumeysakaya2929)
