import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function TypingIndicator({ usernames }) {
  if (!usernames || usernames.length === 0) return <View style={styles.placeholder} />;

  let text;
  if (usernames.length === 1) text = `${usernames[0]} is typing...`;
  else if (usernames.length === 2) text = `${usernames[0]} and ${usernames[1]} are typing...`;
  else text = `${usernames.length} people are typing...`;

  return (
    <View style={styles.container}>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 20, justifyContent: 'center', paddingHorizontal: 16 },
  placeholder: { height: 20 },
  text: { color: '#888', fontSize: 12, fontStyle: 'italic' },
});
