# Campus Lost & Found

A mobile-first lost and found system for a college campus. Students report lost items, desk staff log found items, the system suggests matches, and every return is recorded.

**Live app:** https://lost-and-found-phi-ashy.vercel.app/

> Sign-up is limited to the configured college email domain (`sipnaengg.ac.in`) and invited staff.

## How to access and use

Open **https://lost-and-found-phi-ashy.vercel.app/** in a phone or desktop browser. No installation is needed.

### Students (lost side)
1. Sign in with your college email. New users register first and verify the email.
2. File a lost post and keep one identifying detail private.
3. Your post becomes visible. You can share it on WhatsApp.
4. Browse found posts.
5. If you see your item, or get a match email, visit the desk.

### Desk staff (found side)
1. Sign in with your listed staff email.
2. Take the item from the finder and give a receipt.
3. Post the item with its desk and shelf.
4. Check the suggested matches. Confirm a correct match and notify the owner; otherwise it stays open.

### Collecting an item
1. The owner visits the desk.
2. Staff check the hidden detail and photo ID. If they don't match, the item is not handed over.
3. Staff complete the return form: live photo, details, note and consent.
4. Both posts close and the record is kept for the admin.

### Workflow

```mermaid
flowchart TD
    subgraph Lost["Lost side (student)"]
        A[Sign in with college email] --> B[File lost post, keep one detail private]
        B --> C[Post is visible, share on WhatsApp]
        C --> D[Browse found posts]
    end
    subgraph Found["Found side (staff)"]
        E[Sign in with listed email] --> F[Take item from finder, give receipt]
        F --> G[Post item with desk and shelf]
        G --> H[Check suggested lost matches]
        H --> I{Match confirmed?}
    end
    D --> J[Owner learns of the item]
    I -- Yes: notify --> J
    I -- No --> K[Stays open]
    J --> L[Owner visits the desk]
    L --> M{Hidden detail and photo ID correct?}
    M -- No --> N[Desk keeps the item]
    M -- Yes --> O[Return form: live photo, details, note, consent]
    O --> P[Returned: both posts close, admin keeps the record]
```

### If unclaimed
- **Lost post:** expires at 60 days unless renewed.
- **Found item:** marked pending at 30 days and expired at 60 days, then disposed of.

## Features

**Students**
- Report a lost item with details, a photo and a private identifying detail
- Browse and filter posts, and manage their own
- Receive match alerts

**Desk staff**
- Log found items with a camera photo and receipt number
- Review suggested matches and notify owners by email
- Record returns with receiver details, a live photo and consent

**Admins**
- Manage lost, found, matched and returned items
- Manage people, roles, categories and desks
- View the activity log and export CSV files

## How matching works

A lost post and a found item are compared only if they are in the same category.

| Signal | Points |
|---|---|
| Similarity of item name and description | up to 40 |
| Same brand or same colour | 20 |
| Similar place | 20 |
| Found from 1 day before to 30 days after the lost date | 20 |

Pairs scoring 50 or more (configurable) are suggested to staff, who confirm or reject them.

## Roles and security

| Role | Access |
|---|---|
| Student | Report and browse items |
| Staff | Intake, matching and returns |
| Admin | Management and exports (requires MFA) |
| Super admin | Also manages admin roles (requires MFA) |

- Database access is restricted by role.
- Photos are stored in private buckets (JPEG, up to 300 KB).
- Private identifying details are hidden from other students.
- Audit log entries cannot be edited or deleted.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router
- **Backend:** Supabase (Postgres, Auth, Storage, Edge Functions)
- **Email:** Brevo
- **Hosting:** Vercel
