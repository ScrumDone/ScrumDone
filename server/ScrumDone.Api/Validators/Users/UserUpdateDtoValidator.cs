using FluentValidation;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Validators.Users
{
    public sealed class UserUpdateDtoValidator : AbstractValidator<UserUpdateDto>
    {
        public UserUpdateDtoValidator()
        {
            RuleFor(x => x.Name)
                .NotEmpty()
                .MaximumLength(50)
                .When(x => x.SetProperties.Contains(nameof(UserUpdateDto.Name)));
        }
    }
}
