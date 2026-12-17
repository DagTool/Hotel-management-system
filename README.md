# Hotel Management System (HMS)

Welcome to the **Hotel Management System** — a multi-branch, high-performance hotel management platform built on a modern **Microservices Architecture**. The system is designed specifically for operation managers, receptionists, and system administrators to digitize and optimize hotel operations.

---

## 1. Project Overview

The **Hotel Management System** solves the complexities of traditional hotel operations by modularizing business domains into independent microservices. This decoupling:
- Enhances system **Availability** (tested at 99.982% uptime)
- Optimizes **Performance** with response times under **12.4ms** (95% of requests under 42ms) using the Kong API Gateway
- Adheres to robust **Security** standards based on OWASP Top 10 guidelines

---

## 2. System Architecture

The project is built on an decoupled microservices layout, with independent PostgreSQL databases per service, a Redis cache for JWT session token blacklisting, and a RabbitMQ broker for asynchronous event orchestration.

```mermaid
graph TD
    User([Staff / Administrator]) -->|HTTPS Requests| Kong[Kong API Gateway :8000]
    
    Kong -->|/api/v1/auth| AuthService[Auth Service :3001]
    Kong -->|/api/v1/rooms| RoomService[Room Service :3002]
    Kong -->|/api/v1/guests| GuestService[Guest Service :3003]
    Kong -->|/api/v1/bookings| BookingService[Booking Service :3004]
    Kong -->|/api/v1/services| ServiceSvc[Service Svc :3005]
    Kong -->|/api/v1/payments| PaymentService[Payment Service :3006]
    Kong -->|/api/v1/history| HistoryService[History Service :3007]
    
    %% Database connections
    AuthService --> DB_Auth[(PostgreSQL: auth_db)]
    RoomService --> DB_Room[(PostgreSQL: room_db)]
    GuestService --> DB_Guest[(PostgreSQL: guest_db)]
    BookingService --> DB_Booking[(PostgreSQL: booking_db)]
    ServiceSvc --> DB_Inventory[(PostgreSQL: inventory_db)]
    PaymentService --> DB_Payment[(PostgreSQL: payment_db)]
    HistoryService --> DB_History[(PostgreSQL: history_db)]
    
    %% Cache & Event bus
    AuthService -.-> Redis[(Redis Session Cache)]
    BookingService -.-> RabbitMQ{RabbitMQ Event Bus}
    ServiceSvc -.-> RabbitMQ
    PaymentService -.-> RabbitMQ
    RabbitMQ -.-> HistoryService
```

---

## 3. Technology Stack

| Layer | Technologies & Versions | Rationale & Usage |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, Axios 1.16 | Modern component-driven UI utilizing the latest React features, powered by Vite's ultra-fast bundling and Tailwind's modern utility architecture. |
| **Backend** | Node.js + Express 4.18 | Lightweight, async-driven framework optimized for building RESTful microservice APIs. |
| **Database** | PostgreSQL 16 (Multi-database) | Relational database ensuring ACID compliance. Configured with separate schemas/databases for each service in a single lightweight Postgres instance. |
| **Database Client** | `pg` Driver 8.11 (Raw SQL) | High-performance, direct query driver eliminating ORM overhead and matching microservice minimalism. |
| **API Gateway** | Kong 3.6 (DB-less mode) | High-throughput declarative API routing, local route resolving, and unified entry-point security. |
| **Session Cache** | Redis 7 | In-memory key-value database used for fast retrieval and validation of blacklisted JWT sessions (logout mechanism). |
| **Message Broker** | RabbitMQ 3 | Asynchronous message broker utilizing a Publish/Subscribe pattern to maintain eventual consistency across domains. |
| **DevOps & Cloud** | Docker, Docker Compose, AWS EC2, Nginx | Standardized development environments across machines, orchestrated via Docker Compose, and prepared for AWS EC2/Nginx deployments with SSL. |
| **Testing Suite** | Jest, Supertest, Playwright, k6 | Multi-tier validation: Unit testing (Jest), Integration testing (Supertest), E2E UI testing (Playwright), and Load testing (k6). |

---

## 4. Project Scope

### A. In-Scope Features

1. **Authentication & Authorization:**
   - Operational staff and admin portal logins.
   - Secure JWT mechanism (short-lived access tokens and long-lived refresh tokens).
   - Redis-backed access token blacklisting (secure logouts).
   - Role-Based Access Control (RBAC) defining Staff (receptionist) and Admin privileges.

2. **Branch Management:**
   - Multi-branch support enabling owners to manage multiple hotel locations.
   - Hot-switching branches directly on the UI dashboard to isolate room, guest, and billing data per location.

3. **Room Management:**
   - Custom configurations for room type, room number, floor, and pricing.
   - Dynamic pricing structures supporting Daily Base, Hourly Base, and Hourly Extra rates.
   - Real-time room status tracking (e.g., *Available*, *Occupied*, *Maintenance*).
   - **AI Room Generator:** An integrated AI helper to generate descriptions and optimize attributes for room categories.

4. **Guest Profile Management:**
   - Guest logs containing identity data (Name, Phone number, ID/Passport number).
   - Blacklist management tags for guests with poor history, preventing reservation bookings.

5. **Booking & Reception:**
   - Multi-mode stays supporting hourly, overnight, and daily bookings.
   - Streamlined Check-in validating room readiness and guest flags.
   - Fast Check-out calculation detailing duration and charges.

6. **Room Service & Orders:**
   - Menu lists containing food, beverages, laundry, and amenities.
   - Immediate order tracking mapped directly to active bookings.
   - Multi-status transitions: *Ordered*, *Delivered*, and *Cancelled*. Auto-compounding service charges onto the total bill.

7. **Billing & Invoicing:**
   - Automated checkout billing compiling room stay duration, service orders, and extra charges.
   - Staff-recorded payment flows for Cash, Bank Transfer, and Card payments.
   - History logs for billing audits and bookkeeping.

8. **Auditing & Event Dispatcher:**
   - Message dispatcher utilizing RabbitMQ to notify downstream services (e.g., sending activity logs to the History service).
   - Event audit logs to preserve data transparency.

### B. Out-of-Scope (Not Supported in Current Version)

> [!WARNING]
> The following features are not part of the active development scope and will not be available in this release.

1. **Native Mobile Applications:** Optimized exclusively as a responsive web app for Desktop and Tablet form factors.
2. **Third-Party Online Payment Gateways:** Does not integrate Stripe, PayPal, VNPay, or instant banking QRs. All payment receipts must be validated and logged manually by the desk receptionist.
3. **Localization (i18n):** Serves one primary layout language (Vietnamese content labels with English technical structures).
4. **Customer-Facing Booking Portal:** Built exclusively as an internal Property Management System (PMS). External guests cannot browse or book rooms online directly.
5. **Hardware Integrations:** No integrations with physical devices such as smart locks, magnetic card readers, in-room electricity controls, or landlines.

---

## 5. Repository Structure

```text
webhotel/
├── README.md               # English project documentation (this file)
├── README_VI.md            # Original Vietnamese project documentation
└── hotel-system/
    ├── docker-compose.yml  # Global microservices orchestration
    ├── aws-deploy/         # AWS hosting configurations and scripts
    ├── kong/               # Kong API Gateway declarative configurations
    ├── shared/             # Database initialization SQL and entry scripts
    ├── services/           # Backend microservices
    │   ├── auth-service/   # JWT Auth & User Management (Port 3001)
    │   ├── room-service/   # Hotel Room Configs & Details (Port 3002)
    │   ├── service-svc/    # Room Services & Inventory (Port 3003)
    │   ├── guest-service/  # Guest Registers & Blacklists (Port 3004)
    │   ├── booking-service/# Check-ins/Check-outs & Booking (Port 3005)
    │   ├── payment-service/# Billing & Order Processing (Port 3006)
    │   └── history-service/# Event Logs & Activity Audits (Port 3007)
    ├── frontend/           # React 19 + Vite 8 Web Client (Port 3000)
    └── test-suite/         # Integrated test scripts, logs, and k6 performance configs
```

---

## 6. Getting Started

### Prerequisites
Make sure you have the following installed on your machine:
- [Docker](https://www.docker.com/) & [Docker Compose](https://docs.docker.com/compose/)
- [Node.js](https://nodejs.org/) (v18+ recommended, for running tests locally)

### Running the System Locally
The entire system (databases, services, cache, API gateway, and frontend) is containerized and configured via Docker Compose.

1. Navigate to the project directory:
   ```bash
   cd hotel-system
   ```

2. Build and start all services in the background:
   ```bash
   docker compose up --build -d
   ```

3. Verify that all containers are healthy:
   ```bash
   docker compose ps
   ```

4. Once running:
   - **Frontend Dashboard:** Access it at [http://localhost:3000](http://localhost:3000)
   - **API Gateway Entry:** Reached at [http://localhost:8000/api](http://localhost:8000/api)
   - **RabbitMQ Management Dashboard:** Access it at [http://localhost:15672](http://localhost:15672) (User: `motel`, Password: `motelpass`)
   - **Postgres Database:** Available on port `5433` (User: `motel_user`, Password: `motelpass`)

5. To shut down the services:
   ```bash
   docker compose down -v
   ```

---

## 6b. Chạy trên Cloudflare + Supabase (không cần Docker)

Có thể triển khai bản gộp 1 Cloudflare Worker và dữ liệu trên Supabase thay cho stack Docker ở trên. Xem hướng dẫn và các thay đổi trong [hotel-system/cloudflare/README.md](hotel-system/cloudflare/README.md).

---

## 7. Testing

The repository contains a fully automated test runner validating the system against various quality metrics.

Navigate to the test suite directory:
```bash
cd hotel-system/test-suite
```

Install the testing dependencies:
```bash
npm install
```

### Running Tests
The following npm scripts are configured:

- **Run all tests (Unit, Integration, UI, Availability, Security):**
  ```bash
  npm run test:all
  ```
  This runs all scripts, updates [TEST_REPORT.md](file:///d:/hotel/webhotel/hotel-system/test-suite/TEST_REPORT.md) dynamically with the test results, and prints the summary tables.

- **Run Unit Tests only:**
  ```bash
  npm run test:unit
  ```

- **Run Integration Tests only:**
  ```bash
  npm run test:integration
  ```

- **Run Playwright UI Tests:**
  ```bash
  npm run test:ui
  ```
