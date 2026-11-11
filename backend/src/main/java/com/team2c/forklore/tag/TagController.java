package com.team2c.forklore.tag;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoint for the tags a story can have, under {@code /api/tags}. */
@RestController
@RequestMapping("/api/tags")
public class TagController {

    private final TagService tagService;

    /**
     * Creates the controller. Spring supplies the argument automatically.
     *
     * @param tagService the service that lists tags
     */
    public TagController(TagService tagService) {
        this.tagService = tagService;
    }

    /**
     * Lists every available tag, sorted by name. Used for tag filters and the tag picker.
     *
     * @return the tags with their ids and names, possibly empty
     * @throws ResponseStatusException with 401 if the caller is not logged in
     */
    @GetMapping
    public List<TagResponse> list() {
        return tagService.listAll();
    }
}
