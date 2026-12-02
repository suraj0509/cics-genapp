package com.genapp;

import org.springframework.boot.SpringApplication;
import com.fasterxml.jackson.databind.cfg.CoercionAction;
import com.fasterxml.jackson.databind.cfg.CoercionInputShape;
import com.fasterxml.jackson.databind.type.LogicalType;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class GenAppApplication {

    public static void main(String[] args) {
        SpringApplication.run(GenAppApplication.class, args);
    }

    /** Legacy amount/count fields are integral; reject fractional JSON instead of truncating it. */
    @Bean
    Jackson2ObjectMapperBuilderCustomizer rejectFractionalIntegerCoercion() {
        return builder -> builder.postConfigurer(mapper -> mapper
                .coercionConfigFor(LogicalType.Integer)
                .setCoercion(CoercionInputShape.Float, CoercionAction.Fail));
    }
}
