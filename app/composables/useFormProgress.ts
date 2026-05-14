import type { Ref } from 'vue'
import type { ZodObject, ZodRawShape, ZodTypeAny } from 'zod'

export function useFormProgress<T extends Record<string, unknown>>(
  schema: ZodObject<ZodRawShape>,
  formData: Ref<T>,
) {
  const incompleteFields = computed<string[]>(() => {
    const shape = schema.shape as Record<string, ZodTypeAny>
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
    const shape = schema.shape as Record<string, ZodTypeAny>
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
