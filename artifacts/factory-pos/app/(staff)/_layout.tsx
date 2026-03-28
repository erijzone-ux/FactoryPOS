import { Stack } from "expo-router";
import React from "react";

export default function StaffLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="pos" options={{ headerShown: false }} />
      <Stack.Screen name="slip" options={{ headerShown: false, presentation: "modal" }} />
    </Stack>
  );
}
