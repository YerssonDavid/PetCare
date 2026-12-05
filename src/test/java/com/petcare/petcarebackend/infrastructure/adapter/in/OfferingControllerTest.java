package com.petcare.petcarebackend.infrastructure.adapter.in;

import com.petcare.petcarebackend.application.dto.OfferingDetailResponse;
import com.petcare.petcarebackend.application.dto.OfferingResponse;
import com.petcare.petcarebackend.application.dto.RegisterResponse;
import com.petcare.petcarebackend.application.dto.TimeSlotResponse;
import com.petcare.petcarebackend.application.dto.UpdateOfferingDescriptionRequest;
import com.petcare.petcarebackend.application.exception.NotOfferingOwnerException;
import com.petcare.petcarebackend.application.exception.OfferingAlreadyExistsException;
import com.petcare.petcarebackend.application.exception.OfferingNotFoundException;
import com.petcare.petcarebackend.application.exception.ProviderNotFoundException;
import com.petcare.petcarebackend.application.exception.RoleNotAllowedException;
import com.petcare.petcarebackend.application.port.in.query.OfferingDetailQuery;
import com.petcare.petcarebackend.application.port.in.query.OfferingQuery;
import com.petcare.petcarebackend.application.port.in.registry.OfferingRegistry;
import com.petcare.petcarebackend.application.port.in.update.OfferingDescriptionUpdater;
import com.petcare.petcarebackend.domain.enums.OfferingCategory;
import com.petcare.petcarebackend.domain.enums.OfferingType;
import com.petcare.petcarebackend.infrastructure.exception.GlobalException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class OfferingControllerTest {

    private static final UUID PROVIDER_ID = UUID.randomUUID();

    @Mock
    private OfferingRegistry offeringRegistry;

    @Mock
    private OfferingQuery offeringQuery;

    @Mock
    private OfferingDetailQuery offeringDetailQuery;

    @Mock
    private OfferingDescriptionUpdater offeringDescriptionUpdater;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new OfferingController(
                        offeringRegistry, offeringQuery, offeringDetailQuery, offeringDescriptionUpdater))
                .setControllerAdvice(new GlobalException())
                .build();
    }

    private String body(String price) {
        return """
                {
                  "name": "Baño completo",
                  "description": "Baño y secado",
                  "conditions": "Vacunas al día",
                  "price": %s,
                  "category": "PELUQUERIA",
                  "type": "SERVICIO"
                }
                """.formatted(price);
    }

    @Test
    void publishesOffering() throws Exception {
        UUID id = UUID.randomUUID();
        when(offeringRegistry.publishOffering(eq(PROVIDER_ID), any()))
                .thenReturn(new RegisterResponse(id, "ok", LocalDateTime.now()));

        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("45000")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id.toString()));
    }

    @Test
    void rejectsNegativePrice() throws Exception {
        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("-1")))
                .andExpect(status().isBadRequest());
        verify(offeringRegistry, never()).publishOffering(any(), any());
    }

    @Test
    void rejectsPriceWithMoreThanTwoDecimals() throws Exception {
        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("10.005")))
                .andExpect(status().isBadRequest());
        verify(offeringRegistry, never()).publishOffering(any(), any());
    }

    @Test
    void returnsNotFoundForUnknownProvider() throws Exception {
        when(offeringRegistry.publishOffering(eq(PROVIDER_ID), any())).thenThrow(new ProviderNotFoundException(PROVIDER_ID));

        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("45000")))
                .andExpect(status().isNotFound());
    }

    @Test
    void returnsConflictForRepeatedName() throws Exception {
        when(offeringRegistry.publishOffering(eq(PROVIDER_ID), any())).thenThrow(new OfferingAlreadyExistsException("Baño completo"));

        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("45000")))
                .andExpect(status().isConflict());
    }

    @Test
    void returnsForbiddenWithoutProviderRole() throws Exception {
        when(offeringRegistry.publishOffering(eq(PROVIDER_ID), any())).thenThrow(new RoleNotAllowedException("denied"));

        mockMvc.perform(post("/services").principal(PROVIDER_ID::toString).contentType(MediaType.APPLICATION_JSON).content(body("45000")))
                .andExpect(status().isForbidden());
    }

    @Test
    void listsOfferingsByCategory() throws Exception {
        UUID id = UUID.randomUUID();
        when(offeringQuery.listOfferings(OfferingCategory.PASEO)).thenReturn(List.of(
                new OfferingResponse(id, PROVIDER_ID, "Paseo", "Una hora", null,
                        new BigDecimal("20000.00"), OfferingCategory.PASEO, OfferingType.SERVICIO, null)));

        mockMvc.perform(get("/services").param("category", "PASEO"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.toString()))
                .andExpect(jsonPath("$[0].providerId").value(PROVIDER_ID.toString()))
                .andExpect(jsonPath("$[0].category").value("PASEO"))
                .andExpect(jsonPath("$[0].type").value("SERVICIO"));
    }

    @Test
    void listsEverythingWithoutCategory() throws Exception {
        when(offeringQuery.listOfferings(null)).thenReturn(List.of());

        mockMvc.perform(get("/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void returnsOfferingDetail() throws Exception {
        UUID id = UUID.randomUUID();
        UUID slotId = UUID.randomUUID();
        when(offeringDetailQuery.getOfferingDetail(id)).thenReturn(new OfferingDetailResponse(
                id, "Baño completo", "Baño y secado", "Vacunas al día", new BigDecimal("45000.00"),
                OfferingCategory.PELUQUERIA, OfferingType.SERVICIO, null, PROVIDER_ID, "Vet Sol", "3111111111",
                List.of(new TimeSlotResponse(slotId, LocalDate.of(2026, 11, 10), LocalTime.of(10, 0), LocalTime.of(11, 0)))));

        mockMvc.perform(get("/services/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.description").value("Baño y secado"))
                .andExpect(jsonPath("$.conditions").value("Vacunas al día"))
                .andExpect(jsonPath("$.price").value(45000.00))
                .andExpect(jsonPath("$.providerName").value("Vet Sol"))
                .andExpect(jsonPath("$.providerPhone").value("3111111111"))
                .andExpect(jsonPath("$.freeSlots[0].id").value(slotId.toString()));
    }

    @Test
    void returnsNotFoundForUnknownOffering() throws Exception {
        UUID id = UUID.randomUUID();
        when(offeringDetailQuery.getOfferingDetail(id)).thenThrow(new OfferingNotFoundException(id));

        mockMvc.perform(get("/services/" + id))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsMalformedOfferingId() throws Exception {
        mockMvc.perform(get("/services/not-a-uuid"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updatesADescriptionOfExactly2000Characters() throws Exception {
        UUID id = UUID.randomUUID();
        String description = "a".repeat(2000);

        mockMvc.perform(patch("/services/{id}", id).principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"%s\"}".formatted(description)))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(offeringDescriptionUpdater).updateDescription(id, PROVIDER_ID,
                new UpdateOfferingDescriptionRequest(description));
    }

    private static Stream<String> invalidDescriptionBodies() {
        return Stream.of(
                "{}",
                "{\"description\":null}",
                "{\"description\":\"\"}",
                "{\"description\":\"   \"}",
                "{\"description\":\"%s\"}".formatted("a".repeat(2001))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidDescriptionBodies")
    void rejectsInvalidDescriptionUpdates(String body) throws Exception {
        mockMvc.perform(patch("/services/{id}", UUID.randomUUID()).principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.description").exists());

        verify(offeringDescriptionUpdater, never()).updateDescription(any(), any(), any());
    }

    @Test
    void rejectsDescriptionUpdateWithNoBody() throws Exception {
        mockMvc.perform(patch("/services/{id}", UUID.randomUUID()).principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest());

        verify(offeringDescriptionUpdater, never()).updateDescription(any(), any(), any());
    }

    @Test
    void returnsNotFoundWhenUpdatingAnUnknownOffering() throws Exception {
        UUID id = UUID.randomUUID();
        doThrow(new OfferingNotFoundException(id)).when(offeringDescriptionUpdater)
                .updateDescription(eq(id), eq(PROVIDER_ID), any());

        mockMvc.perform(patch("/services/{id}", id).principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"description\":\"Nueva descripción\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void returnsForbiddenWhenUpdatingAnotherProvidersOffering() throws Exception {
        UUID id = UUID.randomUUID();
        doThrow(new NotOfferingOwnerException()).when(offeringDescriptionUpdater)
                .updateDescription(eq(id), eq(PROVIDER_ID), any());

        mockMvc.perform(patch("/services/{id}", id).principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"description\":\"Nueva descripción\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsDescriptionUpdateWithMalformedOfferingId() throws Exception {
        mockMvc.perform(patch("/services/not-a-uuid").principal(PROVIDER_ID::toString)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"description\":\"Nueva descripción\"}"))
                .andExpect(status().isBadRequest());

        verify(offeringDescriptionUpdater, never()).updateDescription(any(), any(), any());
    }

    @Test
    void rejectsInvalidCategory() throws Exception {
        mockMvc.perform(get("/services").param("category", "NOPE"))
                .andExpect(status().isBadRequest());
    }
}
