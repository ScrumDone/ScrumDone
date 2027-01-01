using Riok.Mapperly.Abstractions;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class FileLabelMapper
    {
        public static partial FileLabelDto ToDto(this FileLabel label);
    }
}
