import { Alert, Box, Button, Chip } from '@mui/material'

import { useTags } from './useTags'
import './TagFilter.css'

/**
 * Row of tag chips for narrowing the discovery page. Clicking a chip selects or deselects that
 * tag, and "Clear tags" appears while any tag is selected.
 *
 * @param selectedTags the names of the tags that are currently selected
 * @param onChange called with the new list of selected tag names
 */
function TagFilter({ selectedTags, onChange }) {
  const { tags, error } = useTags()

  // Adds the tag if it is not selected, removes it if it is
  const handleToggle = (name) => {
    onChange(
      selectedTags.includes(name)
        ? selectedTags.filter((selected) => selected !== name)
        : [...selectedTags, name],
    )
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>
  }

  if (tags.length === 0) {
    return null
  }

  return (
    <Box className="tag-filter" role="group" aria-label="Filter stories by tag">
      {tags.map((tag) => {
        const isSelected = selectedTags.includes(tag.name)
        return (
          <Chip
            key={tag.id}
            label={tag.name}
            color={isSelected ? 'primary' : 'default'}
            variant={isSelected ? 'filled' : 'outlined'}
            className="tag-filter-chip"
            aria-pressed={isSelected}
            onClick={() => handleToggle(tag.name)}
          />
        )
      })}
      {selectedTags.length > 0 && (
        <Button size="small" className="tag-filter-clear" onClick={() => onChange([])}>
          Clear tags
        </Button>
      )}
    </Box>
  )
}

export default TagFilter
