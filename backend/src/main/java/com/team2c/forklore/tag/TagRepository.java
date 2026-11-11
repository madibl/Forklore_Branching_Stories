package com.team2c.forklore.tag;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Repository for reading and writing {@link Tag} rows. */
public interface TagRepository extends JpaRepository<Tag, Long> {

    /**
     * Lists every tag, sorted by name.
     *
     * @return all tags, possibly empty
     */
    List<Tag> findAllByOrderByNameAsc();
}
