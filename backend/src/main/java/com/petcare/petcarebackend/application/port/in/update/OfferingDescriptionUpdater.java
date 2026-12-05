package com.petcare.petcarebackend.application.port.in.update;

import com.petcare.petcarebackend.application.dto.UpdateOfferingDescriptionRequest;

import java.util.UUID;

public interface OfferingDescriptionUpdater {
    void updateDescription(UUID offeringId, UUID providerId, UpdateOfferingDescriptionRequest request);
}
