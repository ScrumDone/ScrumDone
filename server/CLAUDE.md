# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

### Rules
Always try to make as simple changes as possible. Don't overcomplicate the codebase. Make sure your changes follow the simmilar pattern, structure and style to the code already present. After your work add tests that should hold the changes in place so we know if anything moves 

### Server (run from `server/`)

```bash
dotnet test ScrumDone.slnx --verbosity minimal
dotnet ef migrations add <Name> --project ScrumDone.Api                                     # applied automatically on API startup

docker compose --env-file .env.development up --build                   # API + Postgres
docker compose --env-file .env.development up --build scrumdone-api     # rebuild only the API
docker compose --env-file .env.development down -v                      # also wipes the database
```

## Server architecture

Flow per feature: `Controllers/` → `Services/` (`IXService` + `XService`, registered by hand in `Program.cs`) → `AppDbContext`. There is no repository layer.

- **Controllers** inject `IValidator<TDto>` with `[FromServices]`, call `ValidateAndThrowAsync`, read the user with `User.GetUserId()` and delegate.
- **Errors** are signalled by throwing; `Middleware/GlobalExceptionHandler` turns them into ProblemDetails: `ValidationException`/`BadRequestException` → 400, `UnauthorizedAccessException` → 403, `NotFoundException` → 404, `ConflictException` → 409. Foreign key violations also become 400.
- **Validators** (FluentValidation, cascade mode `Stop`) also feed the OpenAPI schema. Don't add `.WithMessage()`.
- **Mapping** uses Mapperly (`Mappers/`) for some paths, while list and detail queries often project straight into DTO records with `.Select(...)`. A new DTO field may have to be added in both. Mapperly can show false errors in the IDE until a build. We have restrained from adding new mappers
- **PATCH** DTOs record which properties were present in the body in `SetProperties`: omitted = unchanged, `null` = clear, value = set. Validators and services must check `SetProperties`, not null.

### Permissions

Roles are `AppRoles.Admin`, `ProjectManager`, `StandardUser`, with cookie authentication through ASP.NET Identity. There are two layers:

1. `[Authorize(Roles = ...)]` on the action.
2. Data-dependent rules (project membership, authorship, which fields may change) inside services, which receive a `userId` or `isStandardUser` argument. `PATCH /assignments/{id}` has a separate `MinimalUpdateAssignmentAsync` for standard users. Some membership rules also apply to managers.

Every new endpoint must be added to the matrix in `ScrumDone.Api.Tests/Permissions/EndpointRolesTests.cs`, otherwise `Matrix_CoversEveryEndpoint` fails.

### Data

- `IHasSoftDelete` entities get a global query filter, and `SaveChangesAsync` turns `Remove` into a soft delete (no database cascade happens). Modifying an already deleted entity throws. Unique indexes on them are filtered on `IsDeleted = false`. Raw SQL has to filter `IsDeleted` itself.
- `SaveChangesAsync` also sets `CreatedAt`/`UpdatedAt`. Synchronous `SaveChanges` is not overridden, so use the async one.
- Assignment statuses are rows, but the names `Done` (sets `CompletedAt`) and `Blocked` are hardcoded in logic, and `Order` defines the Kanban sequence (`0` is the default status).
- Subtasks: same project as the parent, no cycles, at most `MaxFamilySize` tasks per tree, and a parent may not be further along than its child (`Blocked` exempt). The tree is loaded with a recursive SQL CTE in `AssignmentsService`.
- Reports are stored as `jsonb` drafts with an expiry; `ExpiredReportsCleanupService` deletes unsaved ones hourly.
- Files go to S3-compatible storage through `IAmazonS3`.
- On startup (except in `Testing`) the API migrates and seeds the initial admin and reference data (`SeederProdDb`); Development and Staging also get demo data (`SeederDb`).

### Notifications and live updates

- Services call `INotificationsService.NotifyAsync` **after** saving their change. It skips the acting user and blocked users, groups unread notifications of the same type and resource into one, and only logs its own failures. Notifications carry no text: a type (`NotificationTypeNames`, seeded in `SeederProdDb`) and `Items` with everything mentioned, so the client can write the text and open each item (rules on `NotificationItemDto`). Notify only when the event changes what someone has to do or is addressed to them personally.
- `Hubs/LiveHub` (`/hubs/live`) is the only SignalR hub. Stored notifications are pushed by user id. Messages and reactions of an assignment are sent through `AssignmentBroadcaster` to clients that called `JoinAssignment` and are not stored; it checks their access on every event, so never send them through the hub directly. Event names are in `LiveEvents`.
- `DeadlineReminderService` sends one summary per user per day for tasks due tomorrow (Europe/Warsaw).

### Tests

xunit integration tests through `WebApplicationFactory` (`Common/ScrumDoneApiFactory`), one factory per test, with a fake S3 client. `Common/TestAuth` creates logged-in clients and `Permissions/PermissionSeed` seeds a project.

The database is the EF **InMemory** provider by default. Relational-only features (raw SQL such as the subtask CTE, `ExecuteDeleteAsync`) don't work there, and foreign keys and unique indexes are not enforced. Tests that need them use `Common/PostgresFixture` (Testcontainers, so Docker has to be running) and pass its connection string to the factory, as `AssignmentsSubtasksTests` does.

## Git workflow

Branch `feature/<issue-number>-<name>`, commit message ending in `(#<issue>)`, PR into `main` with `Closes #<issue>` in the description.
