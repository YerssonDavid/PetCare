package com.petcare.petcarebackend.application.services;

import com.petcare.petcarebackend.application.dto.UpdateOfferingDescriptionRequest;
import com.petcare.petcarebackend.application.exception.NotOfferingOwnerException;
import com.petcare.petcarebackend.application.exception.OfferingNotFoundException;
import com.petcare.petcarebackend.application.port.out.offering.OfferingRepositoryPort;
import com.petcare.petcarebackend.domain.entity.Offering;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UpdateOfferingDescriptionServiceTest {

    private static final UUID OFFERING_ID = UUID.randomUUID();
    private static final UUID PROVIDER_ID = UUID.randomUUID();
    private static final UpdateOfferingDescriptionRequest REQUEST =
            new UpdateOfferingDescriptionRequest("Paseo individual de 45 minutos");

    @Mock
    private OfferingRepositoryPort offeringRepository;

    @InjectMocks
    private UpdateOfferingDescriptionService service;

    private Offering offeringOwnedBy(UUID providerId) {
        Offering offering = new Offering();
        offering.setId(OFFERING_ID);
        offering.setProviderId(providerId);
        return offering;
    }

    @Test
    void ownerCanUpdateOnlyTheDescription() {
        when(offeringRepository.findById(OFFERING_ID)).thenReturn(Optional.of(offeringOwnedBy(PROVIDER_ID)));
        when(offeringRepository.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST.description())).thenReturn(true);

        service.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST);

        verify(offeringRepository).updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST.description());
        verify(offeringRepository, never()).saveOffering(any());
    }

    @Test
    void rejectsAnotherProvidersOfferingWithoutUpdatingIt() {
        when(offeringRepository.findById(OFFERING_ID)).thenReturn(Optional.of(offeringOwnedBy(UUID.randomUUID())));

        assertThatThrownBy(() -> service.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST))
                .isInstanceOf(NotOfferingOwnerException.class);

        verify(offeringRepository, never()).updateDescription(any(), any(), any());
    }

    @Test
    void rejectsUnknownOffering() {
        when(offeringRepository.findById(OFFERING_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST))
                .isInstanceOf(OfferingNotFoundException.class);

        verify(offeringRepository, never()).updateDescription(any(), any(), any());
    }

    @Test
    void doesNotReportSuccessIfTheOfferingWasDeletedBeforeUpdating() {
        when(offeringRepository.findById(OFFERING_ID)).thenReturn(Optional.of(offeringOwnedBy(PROVIDER_ID)));
        when(offeringRepository.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST.description())).thenReturn(false);

        assertThatThrownBy(() -> service.updateDescription(OFFERING_ID, PROVIDER_ID, REQUEST))
                .isInstanceOf(OfferingNotFoundException.class);
    }
}
