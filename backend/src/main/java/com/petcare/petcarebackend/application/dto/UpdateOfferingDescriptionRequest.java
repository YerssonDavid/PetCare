package com.petcare.petcarebackend.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateOfferingDescriptionRequest(
        @NotBlank
        @Size(max = 2000)
        String description
) {
}
