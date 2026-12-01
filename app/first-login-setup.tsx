import { Feather } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppHeader } from '../src/components/AppHeader';
import { AppText, Button, Card, Screen, SectionTitle } from '../src/components/ui';
import { useAppData } from '../src/data/useAppData';
import { plannedIncomeOf } from '../src/domain/budget';
import { radii, typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

type SetupArea = {
  id: string;
  title: string;
  subtitle: string;
  route: Href;
  done: boolean;
  statusText: string;
};

export default function FirstLoginSetupScreen() {
  const { colors } = useTheme();
  const data = useAppData();

  const hasBudgetIncome =
    (data.budgetPlan ? plannedIncomeOf(data.budgetPlan) > 0 : false) ||
    (data.monthBudgets?.some((budget) => plannedIncomeOf(budget) > 0) ?? false);
  const nonEfGoalsCount = data.goals.filter((goal) => goal.auto !== 'ef').length;

  const areas: SetupArea[] = [
    {
      id: 'budget-income',
      title: 'Budget & monthly income',
      subtitle: 'Monthly income and spending plan',
      route: '/budget-income-form',
      done: hasBudgetIncome,
      statusText: hasBudgetIncome ? 'Configured' : 'Optional',
    },
    {
      id: 'assets',
      title: 'Assets',
      subtitle: 'Savings, deposits, funds, or other holdings',
      route: '/investment-form',
      done: data.holdings.length > 0,
      statusText: data.holdings.length > 0 ? `${data.holdings.length} added` : 'Optional',
    },
    {
      id: 'liabilities',
      title: 'Liabilities',
      subtitle: 'Loans, EMIs, or borrowed balances',
      route: '/liability-form',
      done: data.liabilities.length > 0,
      statusText: data.liabilities.length > 0 ? `${data.liabilities.length} added` : 'Optional',
    },
    {
      id: 'goals',
      title: 'Goals',
      subtitle: 'Savings targets and timelines',
      route: '/goal-form',
      done: nonEfGoalsCount > 0,
      statusText: nonEfGoalsCount > 0 ? `${nonEfGoalsCount} added` : 'Optional',
    },
    {
      id: 'insurance',
      title: 'Insurance',
      subtitle: 'Term life, health, and policy coverage',
      route: '/policy-form',
      done: data.policies.length > 0,
      statusText: data.policies.length > 0 ? `${data.policies.length} added` : 'Optional',
    },
  ];

  const finishToHome = () => {
    router.replace('/(tabs)');
  };

  return (
    <Screen>
      <AppHeader title="Initial setup" showBack={false} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Card>
          <AppText style={[typography.name, { color: colors.text1 }]}>
            {data.settings.name ? `Hi ${data.settings.name}` : 'Optional initial setup'}
          </AppText>
          <AppText style={[typography.meta, { color: colors.text2, marginTop: 4 }]}>
            Set up any areas you want now, or go straight to Home anytime.
          </AppText>
        </Card>

        <SectionTitle>Setup areas</SectionTitle>
        <View style={styles.list}>
          {areas.map((area) => (
            <Pressable
              key={area.id}
              accessibilityRole="button"
              accessibilityLabel={area.title}
              onPress={() => router.push(area.route)}
              style={[
                styles.row,
                {
                  backgroundColor: colors.surface,
                  borderColor: area.done ? colors.ok : colors.border,
                },
              ]}
            >
              <View style={styles.rowText}>
                <AppText style={[typography.name, { color: colors.text1 }]}>{area.title}</AppText>
                <AppText style={[typography.meta, { color: colors.text3 }]}>{area.subtitle}</AppText>
              </View>
              <View style={styles.rowRight}>
                <AppText
                  style={[
                    typography.chip,
                    { color: area.done ? colors.ok : colors.text3 },
                  ]}
                >
                  {area.statusText}
                </AppText>
                <Feather
                  name={area.done ? 'check-circle' : 'chevron-right'}
                  size={18}
                  color={area.done ? colors.ok : colors.text3}
                />
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.actions}>
          <Button
            label="Go to Home"
            icon="home"
            variant="primary"
            onPress={finishToHome}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip remaining setup"
            onPress={finishToHome}
            style={styles.skip}
          >
            <AppText style={[typography.meta, { color: colors.primary }]}>
              Skip remaining setup
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 32, gap: 12 },
  list: { paddingHorizontal: 16, gap: 10 },
  row: {
    borderRadius: radii.card,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowText: { flex: 1, gap: 3 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
