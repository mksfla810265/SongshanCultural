import type { Ref } from 'vue'
import type { ZodTypeAny } from 'zod'

function getSchemaShape(schema: ZodTypeAny): Record<string, ZodTypeAny> {
  let current: ZodTypeAny | undefined = schema
  const visited = new Set<ZodTypeAny>()

  while (current && !visited.has(current)) {
    visited.add(current)

    const shape = (current as ZodTypeAny & { shape?: unknown }).shape
    if (shape && typeof shape === 'object') {
      return shape as Record<string, ZodTypeAny>
    }

    const definition = current._def as {
      schema?: ZodTypeAny
      innerType?: ZodTypeAny
    }
    current = definition.schema ?? definition.innerType
  }

  return {}
}

export function useFormProgress<T extends Record<string, unknown>>(
  schema: ZodTypeAny,
  formData: Ref<T>,
) {
  const shape = getSchemaShape(schema)

  const incompleteFields = computed<string[]>(() => {
    const missing: string[] = []

    for (const [key, fieldSchema] of Object.entries(shape)) {
      // Check if the field is required (not optional/nullable)
      const isOptional = fieldSchema.isOptional() || fieldSchema.isNullable()
      if (isOptional) continue

      const value = formData.value[key]

      if (value === undefined || value === null || value === '') {
        missing.push(key)
        continue
      }

      // Check empty arrays
      if (Array.isArray(value) && value.length === 0) {
        missing.push(key)
        continue
      }

      // Validate individual field
      const result = fieldSchema.safeParse(value)
      if (!result.success) {
        missing.push(key)
      }
    }

    return missing
  })

  const totalRequired = computed(() => {
    return Object.values(shape).filter(
      (fieldSchema) => !fieldSchema.isOptional() && !fieldSchema.isNullable(),
    ).length
  })

  const completionPercent = computed(() => {
    const total = totalRequired.value
    if (total === 0) return 100

    const completed = total - incompleteFields.value.length
    return Math.round((completed / total) * 100)
  })

  const isComplete = computed(() => incompleteFields.value.length === 0)

  return {
    completionPercent,
    incompleteFields,
    isComplete,
  }
}
