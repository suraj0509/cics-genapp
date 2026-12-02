package com.genapp.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Persistent replacement for GenApp's named-counter identity allocation. */
@Entity
@Table(name = "identity_counter")
public class IdentityCounter {

    @Id
    private String name;

    @Column(nullable = false)
    private long nextValue;

    protected IdentityCounter() {
    }

    public IdentityCounter(String name, long nextValue) {
        this.name = name;
        this.nextValue = nextValue;
    }

    public long getNextValue() {
        return nextValue;
    }

    public void advance() {
        nextValue++;
    }
}
