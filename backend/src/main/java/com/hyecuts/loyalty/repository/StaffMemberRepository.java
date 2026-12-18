package com.hyecuts.loyalty.repository;

import com.hyecuts.loyalty.model.StaffMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface StaffMemberRepository extends JpaRepository<StaffMember, UUID> {
    List<StaffMember> findByIsActiveTrueOrderByNameAsc();
    List<StaffMember> findAllByOrderByNameAsc();
    boolean existsByNameIgnoreCase(String name);
}
