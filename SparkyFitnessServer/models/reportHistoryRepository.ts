import { getClient } from '../db/poolManager.js';

export async function getEarliestReportDate(
  userId: string,
  actorId: string,
  today: string,
  timezone: string
): Promise<string | null> {
  const client = await getClient(userId, actorId);
  try {
    // Each source is queried under the actor's RLS context, not a system role.
    // The limit per source lets date indexes find the first eligible row without collecting its entire history.
    const result: { rows: Array<{ earliest_date: string | null }> } =
      await client.query(
        `SELECT TO_CHAR(MIN(day), 'YYYY-MM-DD') AS earliest_date FROM (
        (SELECT entry_date AS day FROM food_entries WHERE user_id = $1 AND food_entry_meal_id IS NULL AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT fem.entry_date FROM food_entry_meals fem
         WHERE fem.user_id = $1 AND fem.entry_date <= $2
           AND EXISTS (SELECT 1 FROM food_entries fe WHERE fe.food_entry_meal_id = fem.id AND fe.user_id = $1)
         ORDER BY fem.entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM check_in_measurements WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM custom_measurements WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM water_intake_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM exercise_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM mood_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM sleep_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM oral_care_sessions WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM medication_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM injection_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM symptom_entries WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM symptom_free_days WHERE user_id = $1 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM health_metric_samples WHERE user_id = $1 AND metric IN ('heart_rate', 'blood_glucose') AND samples <> '[]'::jsonb AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT entry_date FROM daily_health_metrics WHERE user_id = $1 AND resting_heart_rate > 0 AND entry_date <= $2 ORDER BY entry_date LIMIT 1)
        UNION ALL
        (SELECT (start_time AT TIME ZONE $3)::date FROM fasting_logs
         WHERE user_id = $1 AND status = 'COMPLETED' AND end_time IS NOT NULL
           AND start_time < (($2::date + 1)::timestamp AT TIME ZONE $3)
         ORDER BY start_time LIMIT 1)
        UNION ALL
        (SELECT (started_at AT TIME ZONE $3)::date FROM symptom_entries
         WHERE user_id = $1 AND started_at IS NOT NULL
           AND started_at < (($2::date + 1)::timestamp AT TIME ZONE $3)
         ORDER BY started_at LIMIT 1)
      ) AS candidates`,
        [userId, today, timezone]
      );
    return result.rows[0].earliest_date;
  } finally {
    client.release();
  }
}
