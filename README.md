# Smart Coaching Class Management System

## Overview

A web-based coaching class management system developed as a BCA field project and prototype for managing students, academics, attendance, fees, tests, results, study materials, announcements, and timetable information.

## Field Organization

Agrawal Classes  
Ganesh Complex, Chalisgaon

## Project Purpose

This system was designed after studying the workflow of a real coaching class. The existing workflow involved scattered tools such as Excel, WhatsApp, and paper-based tests. The proposed system centralizes the relevant academic and administrative workflows into a single application.

## Features

### Admin
- **Dashboard:** Overview of active students, batches, and pending fees.
- **Student Management:** Directory, enrollment, and status tracking.
- **Academic Configuration:** Manage Courses, Years, Semesters, Subjects, and Batches.
- **Operations:** Attendance tracking, Fee collection, Tests, and Results entry.
- **Communication:** Study Materials distribution, Announcements, and Timetable management.
- **Analytics:** Academic and financial reports.
- **System:** Institute profile and settings.

### Student
- **Dashboard:** Personal academic overview.
- **Profile:** Access personal details.
- **Academics:** View My Attendance, Fees, Tests, Results, and Timetable.
- **Resources:** Access Study Materials and Announcements.

## Technology

- HTML5
- CSS3
- Vanilla JavaScript (ES Modules)
- Firebase Authentication
- Firebase Firestore (NoSQL Database)
- Vercel-compatible static deployment

## Architecture

The application is a Single Page Application (SPA) utilizing vanilla web technologies.
`Frontend UI -> Firebase Authentication -> Firebase Firestore (Database)`

## Academic Configuration

The academic structure is fully configurable rather than hard-coded, flowing hierarchically:
`Course → Year → Semester → Batch → Subject`

## Student Identity

Authenticated students are securely linked to their internal student records through a verified, cryptographically-secure identity chain established upon first login. This ensures students can only query and access data pertaining to their specific identity.

## Security

- **Firebase Authentication:** Handles secure user login and session management.
- **Firestore Security Rules:** Strict server-side enforcement.
- **Role-based Access:** Explicit `admin` vs `student` separation.
- **Student-specific Access Controls:** Students are restricted to reading only their own documents and records.

## Installation / Local Run

Because this is a Vanilla JS ES-Module application, it must be served via a local HTTP server (simply opening `index.html` via `file://` will trigger CORS errors for modules).

1. Clone the repository.
2. Run a local web server in the root directory. For example, using Python or Node.js:
   ```bash
   # Using Python 3
   python -m http.server 8000
   
   # Or using npx
   npx serve .
   ```
3. Open `http://localhost:8000` in your browser.

## Firebase Setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** (Email/Password).
3. Enable **Firestore Database**.
4. Enable **Cloud Storage**.
5. Copy the configuration object from the Firebase Console into `js/config.js`.
6. Deploy the security rules located in the `firebase/` directory to your Firebase Console.

## Deployment

The frontend is a standard static application suitable for direct deployment to Vercel, Netlify, or Firebase Hosting. No build step (e.g., Webpack, Vite) or Node.js backend is required.

## Project Status

**Release Candidate**

## Future Development

- Android application companion
- Improved file storage integrations
- Push notifications
- Parent module
- Analytics dashboards
- Multi-institute support
