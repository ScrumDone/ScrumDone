using FluentValidation;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Validators.Users
{
    public sealed class ProfilePictureUploadDtoValidator : AbstractValidator<ProfilePictureUploadDto>
    {
        public ProfilePictureUploadDtoValidator()
        {
            RuleFor(x => x.File)
                .NotNull()
                .Must(file => file.Length > 0)
                .WithMessage("The file is empty.");
        }
    }
}
