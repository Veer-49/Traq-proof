# TraqProof

Build a complete, production-ready web + mobile-ready task accountability and proof verification application called TaqProof.

1. PRODUCT CONCEPT

TaskProof is an accountability application where users create tasks that must be completed by a specific time.

The user must upload proof of completing the task, usually a photo captured from the app.

Example:

Task: Drink Water
Deadline: 10:00 AM
Proof: Photo required

If the user uploads proof before the deadline:
→ Task becomes COMPLETED.

If the deadline passes and no proof has been submitted:
→ Task becomes MISSED.
→ Trigger a strong alarm/reminder on the user's mobile device.
→ Show the missed task prominently.
→ Record the missed event in the system.

The application should have two major interfaces:

USER MOBILE APPLICATION

ADMIN WEB DASHBOARD

The UI should feel modern, premium, clean, and highly reliable rather than like a basic to-do list.

2. USER TYPES

Create two roles:

USER

Can:

Create tasks

Edit tasks

Delete tasks

Set deadlines

Set recurring tasks

Define whether proof is mandatory

Upload proof

View completed tasks

View missed tasks

View daily/weekly progress

View streaks

Receive reminders

Receive missed-task alerts

ADMIN

Can:

View all users

Create/manage users

View all tasks

Assign tasks

View uploaded proof

View completion status

View missed tasks

View user activity

View compliance statistics

Filter users/tasks

View proof submission timestamps

View task history

3. USER MOBILE APP

Create a mobile-first interface.

The application should be optimized primarily for smartphones.

Main navigation:

Home

Tasks

Add Task

History

Profile

Use a clean bottom navigation bar.

4. USER HOME DASHBOARD

Create a beautiful dashboard showing:

Greeting

"Good morning, Veer 👋"

Today's Progress

Example:

7 / 10 Tasks Completed

Progress bar:
70%

Statistics

Cards:

Completed Today

Pending

Missed

Current Streak

Today's Tasks

Example:

┌─────────────────────────────┐
│ 💧 Drink Water │
│ Due 10:00 AM │
│ Proof Required │
│ │
│ Upload Proof │
└─────────────────────────────┘

Completed tasks should show a green check.

Missed tasks should clearly show:

"Missed — Proof not submitted"

5. CREATE TASK

Create a polished task creation screen.

Fields:

Task Name
Description
Category
Date
Deadline Time
Recurring Task
Proof Required
Proof Type
Grace Period
Alarm Enabled

Categories:

Health

Fitness

Food

Study

Work

Personal

Medicine

Other

Example:

Task Name:
Drink Water

Description:
Drink one glass of water.

Deadline:
10:00 AM

Proof:
Required

Proof Type:
Photo

Grace Period:
10 minutes

Alarm:
Enabled

6. RECURRING TASKS

Allow users to create:

One-time tasks

Daily tasks

Weekly tasks

Custom recurring tasks

Examples:

Every day at 8:00 AM
Every Monday at 6:00 PM
Monday–Friday at 10:00 AM

Allow users to edit/delete recurring schedules.

7. PROOF UPLOAD

This is one of the core features.

When a task requires proof, show:

"Complete Task"

→ Open camera

Prefer capturing a new photo directly inside the app rather than only selecting an old gallery image.

After taking the photo:

Show preview:

[Photo]

Buttons:

Retake
Submit Proof

When submitted:

Save:

User ID

Task ID

Image

Date

Exact upload time

Timestamp

Optional GPS location

Verification status

Then mark the task:

COMPLETED

Display:

"Proof submitted successfully ✓"

8. PROOF GALLERY

Users should be able to see their previous proofs.

Create:

Proof History

Example:

03 Oct 2026

💧 Drink Water
10:03 AM
✓ Verified

🥜 Eat Dry Fruits
1:07 PM
✓ Verified

🏃 Exercise
6:45 PM
✓ Verified

Allow users to open the proof image.

9. MISSED TASK LOGIC

This is extremely important.

The backend should continuously evaluate task deadlines.

Logic:

IF current_time >= task_deadline

AND proof has NOT been submitted

THEN:

task.status = "MISSED"

Create an alarm event.

Example:

Task:
Drink Water

Deadline:
10:00 AM

At 10:00:

Check proof.

If proof exists:
→ COMPLETED

If proof does not exist:
→ Start grace period.

At 10:10:

If proof still does not exist:
→ MISSED
→ Trigger alarm
→ Send notification
→ Record alarm event

The grace period should be configurable per task.

10. ALARM SYSTEM

This is a critical feature.

The mobile application should attempt to provide a strong alarm for missed tasks.

Alarm behavior:

Loud sound

Vibration

Full-screen alarm interface where the mobile OS permits it

Persistent notification

"Upload Proof" button

"Dismiss" button

"Mark as Missed" button

Example screen:

━━━━━━━━━━━━━━━━━━━━━━

🚨 TASK MISSED

Drink Water

You were supposed to complete this task at:

10:00 AM

No proof has been submitted.

[ UPLOAD PROOF ]

[ DISMISS ]

━━━━━━━━━━━━━━━━━━━━━━

IMPORTANT:

Implement this using platform-appropriate alarm/notification mechanisms.

For Android, use native alarm/background functionality where required.

Do NOT assume a normal web notification can override silent mode or Do Not Disturb.

The architecture should support native Android alarm functionality.

For iOS, use Apple's supported notification/alarm capabilities and clearly separate platform-specific functionality.

The UI should never falsely claim that the app can bypass every device-level silent/DND restriction.

11. ALARM SETTINGS

Create an Alarm Settings page.

Options:

Master Alarm:
ON/OFF

Sound:
ON/OFF

Vibration:
ON/OFF

Grace Period:
5 min / 10 min / 15 min / 30 min

Alarm Sound:
Default
Alert 1
Alert 2
Alert 3

Allow users to test the alarm.

Button:

"Test Alarm"

12. TASK STATUS SYSTEM

Use these statuses:

PENDING
COMPLETED
MISSED
OVERDUE
CANCELLED

Use clear visual indicators.

Completed:
✓ Completed

Pending:
◷ Pending

Missed:
✕ Missed

Overdue:
⚠ Overdue

13. TASK DETAILS PAGE

When a user opens a task:

Show:

Task name
Description
Category
Deadline
Recurring schedule
Proof requirement
Grace period
Alarm status
Current status

If completed:

Proof image
Submitted time
Completion time

If missed:

Missed time
Alarm triggered time
Whether alarm was acknowledged

14. HISTORY

Create a complete history page.

Filters:

Today
Yesterday
This Week
This Month
Custom Date

Display:

Date
Task
Deadline
Proof
Completion time
Status

Example:

TaskDeadlineCompletedStatusDrink Water10:0010:03✓Dry Fruits1:00—✕Exercise6:006:40✓

15. USER ANALYTICS

Create a statistics page.

Show:

Completion Rate

92%

Tasks Completed

184

Tasks Missed

16

Current Streak

12 Days

Longest Streak

28 Days

Also create:

Weekly completion chart

Monday ████████
Tuesday ██████
Wednesday █████████
Thursday ███████
Friday ██████████
Saturday ████████
Sunday █████████

Monthly completion statistics.

16. ADMIN WEB DASHBOARD

Create a separate professional admin web application.

Admin navigation:

Dashboard
Users
Tasks
Proofs
Missed Tasks
Reports
Settings

17. ADMIN DASHBOARD

Show large statistics cards:

Total Users
Active Users
Tasks Today
Completed Today
Pending Proofs
Missed Tasks
Overall Completion Rate

Example:

TOTAL USERS
1,245

COMPLETED TODAY
8,932

MISSED TODAY
187

COMPLIANCE
91.4%

18. ADMIN USER MANAGEMENT

Create Users page.

Columns:

Name
Email
Phone
Total Tasks
Completed
Missed
Completion %
Last Activity
Status
Actions

Actions:

View
Edit
Deactivate

Add:

"Create User"

19. ADMIN USER PROFILE

When admin clicks a user, show:

User Profile

Name
Email
Phone
Account Created
Current Streak
Completion Rate

Today's Tasks

Task
Deadline
Proof
Status

Then show:

Weekly Performance

Monthly Performance

Proof History

Missed Task History

Alarm History

20. ADMIN TASK MANAGEMENT

Admin can:

Create task
Assign task
Edit task
Delete task
Change deadline
Change grace period
Enable/disable proof requirement
Enable/disable alarm

Allow admin to assign a task to:

Individual user

Multiple users

All users

21. ADMIN PROOF MANAGEMENT

Create a Proof Review page.

Display:

User
Task
Uploaded Time
Proof Image
Verification Status
Location if available
Actions

Example:

Veer
Drink Water
10:03 AM
[View Image]
Verified

Admin should be able to open the full-size proof.

22. PROOF VERIFICATION

Create a verification architecture that can later support AI.

For now:

verification_status:

PENDING
VERIFIED
REJECTED

Admin can manually verify or reject proof.

Add placeholder architecture for future AI verification.

Potential future checks:

Detect water bottle/glass

Detect food

Detect exercise equipment

Detect duplicate images

Detect reused proof

Detect inappropriate proof

Do not make AI verification mandatory for the initial MVP.

23. MISSED TASK ADMIN PAGE

Create a dedicated page:

"Missed Tasks"

Show:

User
Task
Deadline
Grace Period
Alarm Triggered
Alarm Acknowledged
Current Status

Filters:

Today
Yesterday
This Week
This Month
User
Category

24. REPORTS

Create reports for:

Daily
Weekly
Monthly

Metrics:

Total tasks
Completed
Missed
Completion percentage
Proof submission percentage
Average completion delay
Most missed task
Most consistent users

Allow CSV export.

25. DATABASE

Use Supabase PostgreSQL.

Create these tables:

users
profiles
tasks
task_assignments
task_schedules
proofs
task_logs
alarm_logs
notifications
admin_actions

Suggested structure:

profiles:
id
user_id
name
email
phone
role
avatar_url
created_at

tasks:
id
title
description
category
created_by
deadline
proof_required
proof_type
grace_period
alarm_enabled
recurrence_type
created_at

task_assignments:
id
task_id
user_id
assigned_at

task_schedules:
id
task_id
scheduled_date
deadline
status

proofs:
id
task_id
user_id
image_url
uploaded_at
latitude
longitude
verification_status
verified_by

task_logs:
id
task_id
user_id
scheduled_at
completed_at
status

alarm_logs:
id
task_id
user_id
triggered_at
acknowledged_at
alarm_type

notifications:
id
user_id
task_id
title
message
type
sent_at
read_at

26. SECURITY

Implement proper authentication and authorization.

Users must only be able to access:

Their own tasks

Their own proofs

Their own history

Their own profile

Admins can access appropriate organization-wide data.

Use Supabase Row Level Security.

Never expose Supabase service-role keys in frontend code.

Secure uploaded proof images.

27. STORAGE

Use Supabase Storage.

Bucket:

proof-images

Organize files:

proof-images/
user_id/
year/
month/
date/
task_id_timestamp.jpg

Use secure access policies.

28. DESIGN SYSTEM

Design should look like a modern SaaS/productivity application.

Style:

Minimal

Premium

Modern

Mobile-first

Clean cards

Rounded corners

Smooth animations

Excellent spacing

Strong typography

Clear status colors

Professional dashboard

Avoid making it look childish or like a basic habit tracker.

Use subtle animations for:

Task completion

Progress

Upload

Alarm

Dashboard statistics

29. RESPONSIVE DESIGN

The system must work perfectly on:

Mobile
Tablet
Desktop

The USER interface should prioritize mobile.

The ADMIN interface should prioritize desktop/tablet.

30. IMPORTANT ARCHITECTURE REQUIREMENT

Build the application so the web frontend and mobile application can use the same backend API/database.

Architecture:

Mobile App
↓
Backend/API
↓
Supabase

Admin Web
↓
Backend/API
↓
Supabase

Do not put business-critical task validation only in frontend JavaScript.

Deadline checking and task status should be validated server-side.

31. REAL-TIME UPDATES

Use Supabase realtime where appropriate.

If a user uploads proof:

Admin dashboard should update automatically.

Example:

User uploads proof
↓
Database updated
↓
Admin dashboard automatically changes:

PENDING → COMPLETED

32. NOTIFICATION FLOW

Example:

Task deadline:
10:00 AM

9:45 AM:
"Drink Water is due in 15 minutes."

10:00 AM:
"Drink Water is due now. Upload your proof."

10:10 AM:
"No proof received. Task marked as missed."

Then trigger the mobile alarm where platform permissions/capabilities allow it.

33. IMPORTANT EDGE CASES

Handle:

User uploads proof at exactly deadline

User uploads proof during grace period

User uploads proof after task is marked missed

User deletes/replaces proof

User loses internet connection

User takes proof offline

App is closed

Phone is restarted

User logs in on another device

Duplicate proof submission

Multiple alarms

Recurring task generation

Timezone changes

Daylight saving changes where applicable

For offline mode:

Allow proof to be temporarily stored locally and synchronized when internet returns.

The original capture time should be preserved.

34. MOBILE PERMISSIONS

Request permissions only when needed.

Potential permissions:

Camera
Notifications
Location (optional)
Exact alarm (Android where applicable)
Background functionality where appropriate

Explain why each permission is required before requesting it.

35. ONBOARDING

Create a simple onboarding flow:

Screen 1:

"Set your task."

Screen 2:

"Prove you completed it."

Screen 3:

"Never miss accountability."

Then:

Create Account

36. SAMPLE USER DATA

Create sample data for testing.

Users:

Veer
Rahul
Amit
Priya
Neha

Tasks:

Drink Water
Eat Dry Fruits
Morning Exercise
Study Python
Take Medicine
Read Book
Meditation

Create different completed, pending and missed examples so the admin dashboard looks realistic during development.

37. MVP PRIORITY

Build in this order:

PHASE 1
Authentication
User dashboard
Create task
Task deadline
Proof upload
Task status
History

PHASE 2
Admin dashboard
User management
Proof management
Missed-task management
Reports

PHASE 3
Notifications
Alarm architecture
Recurring tasks
Offline proof upload

PHASE 4
AI proof verification
Advanced analytics
Duplicate proof detection
GPS verification
Teams/organizations

38. MOST IMPORTANT REQUIREMENT

Do NOT create only a static UI/mockup.

Create a functional application with:

Real authentication

Real database

Real task creation

Real task assignment

Real proof upload

Real storage

Real task status

Real admin dashboard

Real-time updates

Proper security

Proper API/backend structure

Use realistic seed/demo data where required.

Before finishing, test the complete flow:

USER:
Create task
→ deadline approaches
→ reminder
→ upload proof
→ task completed
→ proof appears in admin

AND:

USER:
Create task
→ deadline passes
→ no proof
→ grace period passes
→ task marked missed
→ alarm event created
→ admin sees missed task

Make the UI polished enough to be presented as a real SaaS product, not a prototype.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://proof-bound-tasks.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/bf3c2387-8bb3-496b-9003-e617baac4603).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
