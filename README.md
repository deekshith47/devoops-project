# Smart Parking Management System

A beginner friendly full stack parking demo with an Express API, MySQL database, responsive dashboard, Docker packaging, Jenkins pipeline and Docker Hub publishing flow.

## Features

- View 20 parking spaces and live available, reserved and parked counts.
- Reserve an available space with a vehicle number.
- Cancel a reservation before the vehicle checks in.
- Switch to the admin demo view to review booking records, check vehicles in and check them out.
- Persist slot state and booking history in MySQL.
- Prevent two bookings from taking the same space at once with a database transaction and row lock.
- Prevent a vehicle from having more than one active reservation.

## 1. Run it locally with Docker

Install Docker Desktop (or Docker Engine plus the Compose plugin). You do not need to install Node.js or MySQL separately for this path.

Open PowerShell in this project folder and run:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Wait until the database health check passes and the app starts. Open [http://localhost:3000](http://localhost:3000).

For a demo:

1. In **Driver view**, choose any green available slot.
2. Enter a vehicle number, such as `KA 03 AB 1234`, and confirm the booking.
3. To cancel, use the **Cancel** action in the active bookings list.
4. Switch to **Admin view** and select **Check in**. The slot changes to parked.
5. Select **Check out**. The booking becomes completed and the slot becomes available again.

The first start creates the database tables and 20 sample parking slots. Docker keeps database data in a named volume when you stop the containers.

Useful commands:

```powershell
docker compose logs -f app
docker compose down
```

To erase the saved demo bookings and start with a fresh database, run `docker compose down -v` and then `docker compose up --build`. This removes the database volume.

## 2. Project structure

```text
smart-parking-management/
├── public/
│   ├── app.js                  # Dashboard behavior and API calls
│   ├── index.html              # Driver and admin demo views
│   └── styles.css              # Responsive styling
├── .env.example                # Local demo settings template
├── Dockerfile                  # Packages the Node.js app
├── Jenkinsfile                 # Builds and pushes the app image
├── docker-compose.yml          # Local app plus MySQL
├── docker-compose.hub.yml      # Run the Docker Hub image plus MySQL
├── package.json
├── schema.sql                  # Tables and 20 starter slots
└── server.js                   # Express REST API
```

## 3. Push the source to GitHub

Create an empty GitHub repository, then run these commands from this project folder. Replace the example GitHub URL with your repository URL.

```powershell
git init
git add .
git commit -m "Build smart parking management system"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USER/smart-parking-management.git
git push -u origin main
```

For later code changes, run `git add .`, `git commit -m "Describe the change"`, and `git push`.

## 4. Configure Jenkins to build and publish the image

The pipeline in `Jenkinsfile` checks out the GitHub repository, builds the Docker image, then pushes both a build-number tag and `latest` to Docker Hub.

1. Create a Docker Hub repository named `smart-parking` under your Docker Hub username. Create a Docker Hub access token for Jenkins.
2. Set up Jenkins with the **Pipeline**, **Git**, and **Credentials Binding** plugins. The Jenkins agent must have Git, the Docker CLI, and access to a running Docker Engine. Confirm that `docker version` works from that agent.
3. In **Manage Jenkins → Credentials**, add a **Username with password** credential. Use your Docker Hub username, the access token as the password, and the ID `dockerhub-credentials`.
4. Create a Jenkins **Pipeline** job. Select **Pipeline script from SCM**, choose Git, enter your GitHub repository URL and the `main` branch, and set the script path to `Jenkinsfile`.
5. Save and select **Build Now**. A successful run publishes `YOUR-DOCKERHUB-USER/smart-parking:<build-number>` and `YOUR-DOCKERHUB-USER/smart-parking:latest`.

For automatic builds on each push, configure a GitHub webhook to your reachable Jenkins URL ending in `/github-webhook/` and enable the GitHub push trigger in the job. For a first run, manual **Build Now** is enough.

## 5. Run the published Docker Hub image

On the machine where you want to run the published image, make a `.env` file based on `.env.example`. Set `DOCKERHUB_USERNAME` to the account that owns the `smart-parking` image. Change the sample database passwords if the service is reachable by other people.

```powershell
docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
```

Open [http://localhost:3000](http://localhost:3000). To stop it, run:

```powershell
docker compose -f docker-compose.hub.yml down
```

## How the four DevOps tools fit together

| Tool | Use in this project |
|---|---|
| GitHub | Stores the source and Jenkinsfile. |
| Jenkins | Checks out the source, builds a container image and publishes versioned tags. |
| Docker | Packages and runs the application and MySQL database. |
| Docker Hub | Stores the built application image for later deployment. |

## API overview

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Check app-to-database connectivity. |
| `GET` | `/api/slots` | List slot types and current availability. |
| `GET` | `/api/bookings` | List booking records. |
| `POST` | `/api/bookings` | Book a free slot using `{ "slotId": "P01", "vehicleNumber": "KA 03 AB 1234" }`. |
| `PATCH` | `/api/bookings/:id/cancel` | Cancel a booking that has not checked in. |
| `PATCH` | `/api/bookings/:id/entry` | Mark a booked vehicle as parked. |
| `PATCH` | `/api/bookings/:id/exit` | Complete a parked booking and free its slot. |

## Demo scope

This is a learning project. The Driver/Admin selector is only a UI demo switch; there is no login or server-side admin authorization, and the active booking list is shared by every browser. Run it locally or behind suitable access controls. Add authentication and authorization before exposing it to public users. It does not calculate parking fees or model timed reservations.
