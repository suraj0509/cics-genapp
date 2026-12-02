package com.genapp.service;

import com.genapp.model.IdentityCounter;
import com.genapp.repo.CustomerRepository;
import com.genapp.repo.IdentityCounterRepository;
import com.genapp.repo.PolicyRepository;
import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Modernized equivalent of the GenApp named-counter identity allocation:
 * numbers are monotonically allocated and are not reissued after deletion.
 */
@Service
public class IdentityCounterService {

    private final IdentityCounterRepository counters;
    private final CustomerRepository customers;
    private final PolicyRepository policies;
    private final long firstIdentityValue;

    public IdentityCounterService(IdentityCounterRepository counters, CustomerRepository customers,
            PolicyRepository policies, @Value("${genapp.first-identity-value}") long firstIdentityValue) {
        this.counters = counters;
        this.customers = customers;
        this.policies = policies;
        this.firstIdentityValue = firstIdentityValue;
    }

    public long nextCustomerNumber() {
        return next("customer", customers::maxCustomerNumber);
    }

    public long nextPolicyNumber() {
        return next("policy", policies::maxPolicyNumber);
    }

    private long next(String name, LongSupplier currentMax) {
        IdentityCounter counter = counters.findForUpdate(name).orElseGet(() -> {
            long initial = Math.max(firstIdentityValue, currentMax.getAsLong() + 1);
            return counters.save(new IdentityCounter(name, initial));
        });
        long allocated = counter.getNextValue();
        counter.advance();
        counters.save(counter);
        return allocated;
    }
}
