package com.team2c.forklore.tag;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Performs tag listing operations. */
@Service
public class TagService {

    private final TagRepository tags;

    /**
     * Creates the service. Spring supplies the argument automatically.
     *
     * @param tags the repository for reading tags
     */
    public TagService(TagRepository tags) {
        this.tags = tags;
    }

    /**
     * Lists every tag, sorted by name.
     *
     * @return all tags, possibly empty
     */
    @Transactional(readOnly = true)
    public List<TagResponse> listAll() {
        return tags.findAllByOrderByNameAsc().stream().map(TagResponse::of).toList();
    }
}
