## Environments:

First ensure correct .env file is present, then:

**Development** for localhost development \
`docker compose --env-file .env.development up --build`

**Testing** for automated tests \
`docker compose --env-file .env.testing up --build`

**Presentation** for committee, usability testing and QA testing\
`docker compose --env-file .env.staging up --build`

**Production** for production deployment \
`docker compose --env-file .env.production up -d --build`

## Database data:

The data is stored in the docker volume `scrumdone-postgres-data`. It survives restarts, `docker compose down` and removing the containers.
On a server start with `-d` and make docker start with the system, then the app comes back by itself after a reboot.

- **`down -v` DELETES THE WHOLE DATABASE, never use it in production**
- the volume keeps the user, password and database name it was created with. Switching to an `.env` file with different ones needs an empty volume (`down -v`).

**Updating from a version without this volume (once per machine).** Without these steps the app starts with an empty database. \
Run them in `/server`, with your own `.env` file:

1. Before pulling the new version, stop the api and make a backup:
    - `docker stop scrumdone-api`
    - `docker exec scrumdone-postgres sh -c 'pg_dump -U $POSTGRES_USER -Fc -f /tmp/scrumdone.dump $POSTGRES_DB'`
    - `docker cp scrumdone-postgres:/tmp/scrumdone.dump scrumdone.dump`
2. Pull the new version and start only the database:
    - `docker compose --env-file .env.production up -d --wait postgres`
3. Restore the backup:
    - `docker cp scrumdone.dump scrumdone-postgres:/tmp/scrumdone.dump`
    - `docker exec scrumdone-postgres sh -c 'pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --exit-on-error /tmp/scrumdone.dump'`
4. Start everything and check that the data is there. Keep the backup file in a safe place:
    - `docker compose --env-file .env.production up -d --build`

## Build:

**The following instructions are for dev environment, adjust accordingly**

- Install Docker https://docs.docker.com/desktop/setup/install/windows-install/
- Run the docker engine (opening downloaded docker dektop should do it)
- Open a terminal and navigate to the `/server` directory of the project.
- Ensure filled in `.env.development` is present
- `docker compose --env-file .env.development up --build`
- access scalar api documentation at http://localhost:8080/scalar/v1
- test connection with endpoints like http://localhost:8080/api/utils/health

## When you're done testing or want to rebuild the image from scratch:
- `docker compose --env-file .env.development down -v` (**deletes the database**, leave out `-v` to keep it)

## Rebuild api only for faster development:
- `docker compose --env-file .env.development up --build scrumdone-api`

## Run tests with:
- `dotnet test ScrumDone.slnx --no-restore --verbosity minimal`

## For every endpoint:
- Create enpoint inside controller
- Add Service inside service contract
- Add implementation inside related service file
- Create needed dtos
- Create and use the required mappers (this step can be skipped, though it's good practice for maintainability)
    - Compiler can throw some false positives here, just build with `Ctrl+Shift+B`
- Create and connect needed validators
    - Don't use:
        - `.WithMessage()` as errors are handled by `GlobalErrorHandler`
- Ensure all edge cases are handled correctly

## API docs:
- BODY parameter is required only when docs specify
- Some GET endpoints may allow lists in query but scalar won't display that properly
- PATCH behaviour:
    - omission in body -> no update
    - null -> set to empty
    - value -> set to value
    - **in PATCH no field is considered required** even if the docs say otherwise (openapi issue), 
- for better llm prompts use raw api docs from `http://localhost:8080/openapi/v1.json`
- because we don't have user sessions yet frontend should pick a random user for testing
- there is one big GET /assigment endpoint, USE QUERIES MINDFULLY TO AVOID PAGINATION LIMIT AND MANY REQUESTS. For instance:
    - when building kanban each status can be build by one request (specified `statusId`)
    - when building callendar use `duefrom`, `dueto`
    - when building sprint planner make one query for each expanded sprint

## FAQ:
- when running docker with `-d` logs won't display. Either avoid that or look through `docker logs -f scrumdone-api`