package com.team2c.forklore.tag;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A label such as "fantasy" that can be put on many stories. Names are unique. */
@Entity
@Table(name = "tags")
public class Tag {

    /** Database-generated primary key. */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String name;

    /** Required by JPA so Hibernate can create instances. Not for application code. */
    protected Tag() {
    }

    /**
     * Creates a tag that has not been saved yet.
     *
     * @param name the unique tag name
     */
    public Tag(String name) {
        this.name = name;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }
}
