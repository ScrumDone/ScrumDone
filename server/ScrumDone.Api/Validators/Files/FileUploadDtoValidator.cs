using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public class FileUploadDtoValidator : AbstractValidator<FileUploadDto>
    {
        public FileUploadDtoValidator()
        {
            RuleFor(x => x)
                .Must(x => new[] { x.ProjectId, x.AssignmentId}.Count(p => p.HasValue) <= 1)
                .WithMessage("A file can belong to only one of: project, assignment, message.");

            RuleFor(x => x.Description).MaximumLength(500);
        }

    }
}