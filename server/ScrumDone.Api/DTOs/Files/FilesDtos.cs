using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace ScrumDone.Api.DTOs.Files
{
    public class FilesQueryDto
    {
        public int Page { get; set; } = 1;
        public int Limit { get; set; } = 50;
    }

    public record FileDto(
        Guid Id, 
        string Name, 
        long SizeBytes, 
        DateTimeOffset CreatedAt, 
        Guid AuthorId
    );
}