package com.petcare.petcarebackend.application.services;

import com.petcare.petcarebackend.application.dto.UpdateOfferingDescriptionRequest;
import com.petcare.petcarebackend.application.exception.NotOfferingOwnerException;
import com.petcare.petcarebackend.application.exception.OfferingNotFoundException;
import com.petcare.petcarebackend.application.port.in.update.OfferingDescriptionUpdater;
import com.petcare.petcarebackend.application.port.out.offering.OfferingRepositoryPort;
import com.petcare.petcarebackend.domain.entity.Offering;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UpdateOfferingDescriptionService implements OfferingDescriptionUpdater {

    private final OfferingRepositoryPort offeringRepository;

    @Override
    @Transactional
    public void updateDescription(UUID offeringId, UUID providerId, UpdateOfferingDescriptionRequest request) {
        Offering offering = offeringRepository.findById(offeringId)
                .orElseThrow(() -> new OfferingNotFoundException(offeringId));

        if (!offering.getProviderId().equals(providerId)) {
            throw new NotOfferingOwnerException();
        }

        if (!offeringRepository.updateDescription(offeringId, providerId, request.description())) {
            throw new OfferingNotFoundException(offeringId);
        }
    }
}
