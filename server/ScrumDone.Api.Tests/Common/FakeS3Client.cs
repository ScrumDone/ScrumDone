using System.Collections.Concurrent;
using System.Net;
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

    public ICollection<string> Keys => _objects.Keys;

    // An upload with exactly this content fails, like a storage outage
    public const string FailingContent = "storage failure";

    public override async Task<PutObjectResponse> PutObjectAsync(PutObjectRequest request, CancellationToken cancellationToken = default)
    {
        using var buffer = new MemoryStream();
        await request.InputStream.CopyToAsync(buffer, cancellationToken);
        if (Encoding.UTF8.GetString(buffer.ToArray()) == FailingContent)
            throw new AmazonS3Exception("Storage is down");
        _objects[request.Key] = buffer.ToArray();
        return new PutObjectResponse();
    }

    // Files seeded straight into the database have no stored content, so they get a default one.
    // Thumbnails are optional, so a missing one is a 404, like in the real storage.
    public override Task<GetObjectResponse> GetObjectAsync(string bucketName, string key, CancellationToken cancellationToken = default)
    {
        if (key.StartsWith("thumbnails/") && !_objects.ContainsKey(key))
            throw new AmazonS3Exception("Not found") { StatusCode = HttpStatusCode.NotFound };
        var content = _objects.GetValueOrDefault(key) ?? Encoding.UTF8.GetBytes("seeded file");
        return Task.FromResult(new GetObjectResponse { ResponseStream = new MemoryStream(content) });
    }

    public override Task<DeleteObjectResponse> DeleteObjectAsync(string bucketName, string key, CancellationToken cancellationToken = default)
    {
        _objects.TryRemove(key, out _);
        return Task.FromResult(new DeleteObjectResponse());
    }
}
