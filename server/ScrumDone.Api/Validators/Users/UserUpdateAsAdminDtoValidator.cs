using FluentValidation;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Validators.Companies
{
    public sealed class UserUpdateAsAdminDtoValidator : AbstractValidator<UserUpdateAsAdminDto>
    {
        public UserUpdateAsAdminDtoValidator()
        {
            RuleFor(x => x.Name)
                .NotEmpty()
                .MaximumLength(50)
                .When(x => x.SetProperties.Contains(nameof(UserUpdateAsAdminDto.Name)));

            RuleFor(x => x.UserName)
                .NotEmpty()
                .MaximumLength(50)
                .When(x => x.SetProperties.Contains(nameof(UserUpdateAsAdminDto.UserName)));

            RuleFor(c => c.Email)
                .NotEmpty()
                .EmailAddress()
                .MaximumLength(128)
                .When(x => x.SetProperties.Contains(nameof(UserUpdateAsAdminDto.Email)));
        }
    }
}
