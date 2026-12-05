package com.petcare.petcarebackend.infrastructure.adapter.repository;

import com.petcare.petcarebackend.domain.enums.OfferingCategory;
import com.petcare.petcarebackend.infrastructure.entity.OfferingJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OfferingRepository extends JpaRepository<OfferingJpa, UUID> {
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update OfferingJpa o set o.description = :description
            where o.id = :offeringId and o.provider.id = :providerId
            """)
    int updateDescription(@Param("offeringId") UUID offeringId,
                          @Param("providerId") UUID providerId,
                          @Param("description") String description);

    boolean existsByProviderIdAndNameNormalized(UUID providerId, String nameNormalized);
    List<OfferingJpa> findByCategory(OfferingCategory category);
}
