using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public class FilesQueryDtoValidator : AbstractValidator<FilesQueryDto>
    {
        public FilesQueryDtoValidator() 
        {
            RuleFor(x => x.ProjectIds)
            .Must(i => i!.Count() <= 100)
            .When(x => x.ProjectIds != null);

            RuleFor(x => x.AssignmentIds)
            .Must(i => i!.Count() <= 100)
            .When(x => x.AssignmentIds != null);

            RuleFor(x => x.MessageIds)
            .Must(i => i!.Count() <= 100)
            .When(x => x.MessageIds != null);

            RuleFor(x => x.LabelIds)
            .Must(i => i!.Count() <= 100)
            .When(x => x.LabelIds != null);

            RuleFor(x => x.Page)
                .GreaterThanOrEqualTo(1);

            RuleFor(x => x.Limit)
                .InclusiveBetween(1, 100);
        }
    }
}