package com.genapp.repo;

import com.genapp.model.IdentityCounter;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface IdentityCounterRepository extends JpaRepository<IdentityCounter, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from IdentityCounter c where c.name = :name")
    Optional<IdentityCounter> findForUpdate(String name);
}
