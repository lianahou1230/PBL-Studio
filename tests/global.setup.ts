import { resetFunctionTestData } from "./fixtures/function-test-data"

export default async function globalSetup() {
  await resetFunctionTestData()
}
