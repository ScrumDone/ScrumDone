using Testcontainers.PostgreSql;
using Xunit;

namespace ScrumDone.Api.Tests.Common;

// A real Postgres in Docker, for what InMemory cannot run (raw SQL, transactions).
// One container per test class; every ScrumDoneApiFactory still gets its own database.
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16").Build();

    public string ConnectionString => _container.GetConnectionString();

    public Task InitializeAsync() => _container.StartAsync();

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();
}
