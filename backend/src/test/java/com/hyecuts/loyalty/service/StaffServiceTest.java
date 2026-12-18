package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.StaffMember;
import com.hyecuts.loyalty.repository.StaffMemberRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StaffServiceTest {

    @Mock private StaffMemberRepository staffMemberRepository;
    @InjectMocks private StaffService staffService;

    @Test
    void createStaff_trimsAndSavesValidMember() {
        StaffMember input = new StaffMember();
        input.setId(UUID.randomUUID()); // should be nulled
        input.setName("  Dani  ");
        input.setRole("  Master Barber  ");
        when(staffMemberRepository.existsByNameIgnoreCase("Dani")).thenReturn(false);
        when(staffMemberRepository.save(any(StaffMember.class))).thenAnswer(inv -> inv.getArgument(0));

        StaffMember saved = staffService.createStaff(input);
        assertNull(saved.getId());
        assertEquals("Dani", saved.getName());
        assertEquals("Master Barber", saved.getRole());
        assertTrue(saved.getIsActive());
    }

    @Test
    void createStaff_rejectsDuplicateOrBlankName() {
        StaffMember blank = new StaffMember();
        blank.setName("   ");
        blank.setRole("Barber");
        assertThrows(InvalidRequestException.class, () -> staffService.createStaff(blank));

        StaffMember dup = new StaffMember();
        dup.setName("Haiqal");
        dup.setRole("Barber");
        when(staffMemberRepository.existsByNameIgnoreCase("Haiqal")).thenReturn(true);
        assertThrows(InvalidRequestException.class, () -> staffService.createStaff(dup));
    }

    @Test
    void deactivateStaff_setsInactiveOrThrows404() {
        UUID id = UUID.randomUUID();
        StaffMember existing = new StaffMember();
        existing.setId(id);
        existing.setIsActive(true);
        when(staffMemberRepository.findById(id)).thenReturn(Optional.of(existing));
        when(staffMemberRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        StaffMember result = staffService.deactivateStaff(id);
        assertFalse(result.getIsActive());

        UUID missing = UUID.randomUUID();
        when(staffMemberRepository.findById(missing)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> staffService.deactivateStaff(missing));
    }
}
