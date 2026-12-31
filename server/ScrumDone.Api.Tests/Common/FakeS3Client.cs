using System.Collections.Concurrent;
using System.Text;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;

namespace ScrumDone.Api.Tests.Common;

// In-memory replacement for the file storage, so tests never touch the network
internal sealed class FakeS3Client() : AmazonS3Client(
    new BasicAWSCredentials("test", "test"),
    new AmazonS3Config { ServiceURL = "http://localhost" })
{
    private readonly ConcurrentDictionary<string, byte[]> _objects = new();

    public override async Task<PutObjectResponse> PutObjectAsync(PutObjectRequest request, CancellationToken cancellationToken = default)
    {
        using var buffer = new MemoryStream();
        await request.InputStream.CopyToAsync(buffer, cancellationToken);
        _objects[request.Key] = buffer.ToArray();
        return new PutObjectResponse();
    }

    // Files seeded straight into the database have no stored content, so they get a default one
    public override Task<GetObjectResponse> GetObjectAsync(string bucketName, string key, CancellationToken cancellationToken = default)
    {
        var content = _objects.GetValueOrDefault(key) ?? Encoding.UTF8.GetBytes("seeded file");
        return Task.FromResult(new GetObjectResponse { ResponseStream = new MemoryStream(content) });
    }

    public override Task<DeleteObjectResponse> DeleteObjectAsync(string bucketName, string key, CancellationToken cancellationToken = default)
    {
        _objects.TryRemove(key, out _);
        return Task.FromResult(new DeleteObjectResponse());
    }
}
