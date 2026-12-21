package com.nestai;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class NestaiBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(NestaiBackendApplication.class, args);
	}

}
