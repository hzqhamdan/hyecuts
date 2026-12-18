package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.StaffMember;
import com.hyecuts.loyalty.repository.StaffMemberRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class StaffService {

    private final StaffMemberRepository staffMemberRepository;

    public StaffService(StaffMemberRepository staffMemberRepository) {
        this.staffMemberRepository = staffMemberRepository;
    }

    public List<StaffMember> getActiveStaff() {
        return staffMemberRepository.findByIsActiveTrueOrderByNameAsc();
    }

    public List<StaffMember> getAllStaff() {
        return staffMemberRepository.findAllByOrderByNameAsc();
    }

    @Transactional
    public StaffMember createStaff(StaffMember staff) {
        if (staff.getName() == null || staff.getName().isBlank()) {
            throw new InvalidRequestException("Staff name is required.");
        }
        if (staff.getRole() == null || staff.getRole().isBlank()) {
            throw new InvalidRequestException("Staff role is required.");
        }
        String name = staff.getName().trim();
        if (staffMemberRepository.existsByNameIgnoreCase(name)) {
            throw new InvalidRequestException("A staff member named \"" + name + "\" already exists.");
        }
        staff.setId(null);
        staff.setName(name);
        staff.setRole(staff.getRole().trim());
        if (staff.getIsActive() == null) {
            staff.setIsActive(true);
        }
        return staffMemberRepository.save(staff);
    }

    @Transactional
    public StaffMember updateStaff(UUID id, StaffMember updates) {
        StaffMember existing = staffMemberRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Staff member not found"));

        if (updates.getName() != null) {
            if (updates.getName().isBlank()) {
                throw new InvalidRequestException("Staff name is required.");
            }
            String trimmed = updates.getName().trim();
            if (!trimmed.equalsIgnoreCase(existing.getName()) && staffMemberRepository.existsByNameIgnoreCase(trimmed)) {
                throw new InvalidRequestException("A staff member named \"" + trimmed + "\" already exists.");
            }
            existing.setName(trimmed);
        }
        if (updates.getRole() != null && !updates.getRole().isBlank()) {
            existing.setRole(updates.getRole().trim());
        }
        if (updates.getScheduleJson() != null) {
            existing.setScheduleJson(updates.getScheduleJson());
        }
        if (updates.getIsActive() != null) {
            existing.setIsActive(updates.getIsActive());
        }
        return staffMemberRepository.save(existing);
    }

    @Transactional
    public StaffMember deactivateStaff(UUID id) {
        StaffMember existing = staffMemberRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Staff member not found"));
        existing.setIsActive(false);
        return staffMemberRepository.save(existing);
    }
}
