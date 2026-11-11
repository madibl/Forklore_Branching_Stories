package com.team2c.forklore.tag;

/**
 * JSON shape returned for each tag.
 *
 * @param id the tag's id
 * @param name the tag's unique name
 */
public record TagResponse(Long id, String name) {

    /** Builds the response for {@code tag}. */
    static TagResponse of(Tag tag) {
        return new TagResponse(tag.getId(), tag.getName());
    }
}
