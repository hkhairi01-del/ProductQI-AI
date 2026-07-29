import React from 'react';
import { ScrollView, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useColors } from '@/hooks/useColors';

const CATEGORIES = [
  'All',
  'Home & Kitchen',
  'Beauty & Health',
  'Pet Supplies',
  'Fitness',
  'Tech Gadgets',
  'Fashion',
  'Kids & Toys',
  'Outdoor',
  'Car Accessories',
  'Office',
  'Garden',
];

interface Props {
  selected: string;
  onSelect: (category: string) => void;
  categories?: string[];
}

export function CategoryPills({ selected, onSelect, categories = CATEGORIES }: Props) {
  const colors = useColors();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scroll}
    >
      {categories.map((cat) => {
        const isActive = selected === cat || (selected === 'all' && cat === 'All');
        return (
          <TouchableOpacity
            key={cat}
            style={[
              styles.pill,
              {
                backgroundColor: isActive ? colors.primary : colors.secondary,
                borderColor: isActive ? colors.primary : colors.border,
              },
            ]}
            onPress={() => onSelect(cat === 'All' ? 'all' : cat)}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.pillText,
                { color: isActive ? colors.primaryForeground : colors.mutedForeground },
              ]}
            >
              {cat}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 0,
    gap: 8,
    paddingVertical: 2,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
});
