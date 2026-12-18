package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.model.StaffMember;
import com.hyecuts.loyalty.service.StaffService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/staff")
public class StaffController {

    private final StaffService staffService;

    public StaffController(StaffService staffService) {
        this.staffService = staffService;
    }

    @GetMapping("/active")
    public ResponseEntity<List<StaffMember>> getActiveStaff() {
        return ResponseEntity.ok(staffService.getActiveStaff());
    }

    @GetMapping
    public ResponseEntity<List<StaffMember>> getAllStaff() {
        return ResponseEntity.ok(staffService.getAllStaff());
    }

    @PostMapping
    public ResponseEntity<StaffMember> createStaff(@RequestBody StaffMember staff) {
        return ResponseEntity.ok(staffService.createStaff(staff));
    }

    @PutMapping("/{id}")
    public ResponseEntity<StaffMember> updateStaff(@PathVariable UUID id, @RequestBody StaffMember updates) {
        return ResponseEntity.ok(staffService.updateStaff(id, updates));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<StaffMember> deactivateStaff(@PathVariable UUID id) {
        return ResponseEntity.ok(staffService.deactivateStaff(id));
    }
}
